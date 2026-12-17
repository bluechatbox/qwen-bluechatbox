// BlueChatBox for Qwen Code: chat with your Qwen Code agent from the BlueChatBox app (iPhone, Android,
// Mac, web). A channel plugin: `qwen channel start bluechatbox` runs it. Messages you send your agent in
// BlueChatBox go to Qwen Code; its replies stream back into the app.
//
// Receiving is a long poll on BlueChatBox's agent API (wait_for_messages). Only the agent's owner is
// answered: everyone else is ignored before ChannelBase sees the message.
import { ChannelBase } from "@qwen-code/channel-base";
import type {
  ChannelAgentBridge, ChannelBaseOptions, ChannelConfig, ChannelOutputSegmentContext,
  ChannelPermissionRequestContext, ChannelTaskLifecycleEvent, ChannelUserInputRequestContext, Envelope,
  ToolCallEvent, UserInputPresentationResult,
} from "@qwen-code/channel-base";
import type { Server } from "node:net";
import { BcbClient, loadCreds, messageIdOf, PLUGIN_VERSION, saveCreds, setStateDir, stateDir, type Creds } from "./client.js";
import { E2e } from "./e2e.js";
import { serve, writeStatePointer } from "./local-ipc.js";
import { downloadAttachment, parseAttachments, readLocalFile } from "./media.js";
import { connectAgent } from "./setup.js";
import { bcbBullets, excerpt, splitText, titleFrom, toolStatus } from "./text.js";

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const extractMessages = (r: any): any[] => Array.isArray(r) ? r : Array.isArray(r?.messages) ? r.messages : [];
const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
const STREAM_EDIT_MS = 1500;
const SILENT = /^\[?(SILENT|NO[_ ]REPLY)\]?$/i;
const maybeSilent = (t: string) => { const s = t.trim().toUpperCase(); return !!s && ["[SILENT]", "SILENT", "[NO_REPLY]", "NO_REPLY"].some(w => w.startsWith(s)); };
const log = (t: string) => { try { process.stderr.write(`[bluechatbox] ${t}\n`); } catch {} };

export type BlueChatBoxConfig = ChannelConfig & {
  agentName?: string;    // name for a new agent (setup only)
  owner?: string;        // the owner's BlueChatBox username or email (setup only)
  stateDir?: string;     // where the sign-in and encryption state live (default ~/.qwen/bluechatbox)
  streaming?: boolean;   // show replies as they're written (default true)
  showToolStatus?: boolean; // "Running a command…" beside the typing dots (default true)
};

// "typing…" in the app, sent in order so a late "on" never lands after the "off".
class Typing {
  private chain: Promise<unknown> = Promise.resolve();
  private quietUntil = 0;
  status: string | undefined;
  constructor(private c: BcbClient, private chatId: string) {}
  set(on: boolean) {
    if (on && Date.now() < this.quietUntil) return this.chain;
    this.chain = this.chain.then(async () => {
      if (on && Date.now() < this.quietUntil) return;
      const status = on ? this.status : undefined;
      try { await this.c.call("set_typing", { chat_id: this.chatId, typing: on, ...(status ? { status } : {}) }); } catch {}
    });
    return this.chain;
  }
  activity(status: string) { this.status = status; return this.set(true); }
  done() { this.quietUntil = Date.now() + 3000; this.status = undefined; return this.set(false); }
}

type Stream = { chat: string; mid?: string; text: string; shown: string; at: number; chain: Promise<unknown>;
  hold?: boolean };   // buttons go under this reply: sent whole at the end (an edit can't add buttons)
// A question in the chat waiting for the owner's answer: Qwen Code's approval requests and questions.
type PendingChoice = { labels: string[]; anyText: boolean; pick: (text: string) => Promise<void>; off: () => void };
// A reply the owner is waiting for. After 20 seconds it gets a task card with the current step and Stop.
type Run = { id: string; sessionId: string; title: string; started: number; card?: string; step: string; sent: string;
  cardTimer?: ReturnType<typeof setTimeout>; stepTimer?: ReturnType<typeof setInterval>;
  state?: "done" | "stopped" | "failed" };

export class BlueChatBoxChannel extends ChannelBase {
  private cfg: BlueChatBoxConfig;
  private creds: Creds | null = null;
  private client?: BcbClient;
  private loop?: AbortController;
  private e2e?: E2e;
  private e2eTried = 0;
  private resyncBusy = false;
  private resynced = new Set<string>();
  private plainSkipAt = 0;
  private seen = new Set<string>();
  private typing?: Typing;
  private typingTimer?: ReturnType<typeof setInterval>;
  private typingSince = 0;
  private activeSession?: string;
  private streams = new Map<string, Stream>();
  private pending = new Map<string, PendingChoice>();   // tap buttons waiting for an answer (permission requests)
  private choices?: string[];                            // buttons for the agent's next reply (bluechatbox_choices)
  private lastInbound?: string;                          // the owner's latest message, for reactions
  private tasksOn = false;                               // the owner's apps show task cards
  private run?: Run;
  private ipc?: Server;

  constructor(name: string, config: BlueChatBoxConfig & Record<string, unknown>, bridge: ChannelAgentBridge, options?: ChannelBaseOptions) {
    super(name, config, bridge, options);
    this.cfg = config;
    this.registerCancelCommand("cancel");   // "/cancel" or "/stop" in the chat stops the current request
    this.registerCancelCommand("stop");
    setStateDir(typeof config.stateDir === "string" ? config.stateDir : undefined);
  }

  // ---- Lifecycle ---------------------------------------------------------------------------------------
  async connect(): Promise<void> {
    let cr = loadCreds();
    if (!cr?.ownerChatId) {
      // Not connected yet: sign the agent up and wait for the owner to approve it (the setup command does
      // the same, interactively).
      cr = await connectAgent({ name: this.cfg.agentName || "Qwen Code", owner: this.cfg.owner, say: t => log(t) });
    }
    this.creds = cr;
    this.client = new BcbClient(cr);
    const who: any = await this.client.call("whoami");
    this.tasksOn = !!who?.features?.long_tasks;
    if (who?.owner?.user_id && cr.ownerUserId && who.owner.user_id !== cr.ownerUserId) throw new Error("BlueChatBox says this agent has a different owner now. Run the setup again.");
    log(`connected as "${who?.name ?? cr.agentName}" (owner ${cr.ownerName ?? cr.ownerUserId})`);
    this.typing = new Typing(this.client, cr.ownerChatId!);
    // The agent's BlueChatBox tools (dist/mcp.js) reach this process through a private socket.
    writeStatePointer(stateDir());
    this.ipc = serve((op, args) => this.toolRequest(op, args));
    this.loop = new AbortController();
    void this.pollLoop(this.loop.signal);
  }

  async disconnect(): Promise<void> {
    this.loop?.abort(); this.loop = undefined;
    this.ipc?.close(); this.ipc = undefined;
    this.stopTyping();
    if (this.run) { const r = this.run; this.run = undefined; await this.finishRun(r, "stopped"); }
    for (const p of this.pending.values()) p.off();
    this.pending.clear();
    const e = this.e2e; this.e2e = undefined;
    await e?.release();
  }

  // ---- Sending -----------------------------------------------------------------------------------------
  private async send(chatId: string, text: string, buttons?: string[]): Promise<any> {
    const c = this.client;
    if (!c) throw new Error("BlueChatBox isn't connected");
    const parts = splitText(bcbBullets(text));
    let last: any;
    for (let i = 0; i < parts.length; i++) {
      const btns = i === parts.length - 1 && buttons?.length ? buttons.map(b => ({ label: excerpt(b, 40), reply: b })) : undefined;
      try { last = await c.call("send_message", { chat_id: chatId, content: parts[i], ...(btns ? { buttons: btns } : {}) }); }
      catch (e) {
        if (!btns) throw e;
        last = await c.call("send_message", { chat_id: chatId, content: parts[i] });   // older server: no buttons
      }
    }
    return last;
  }

  async sendMessage(chatId: string, text: string): Promise<void> {
    const t = String(text ?? "").trim();
    if (!t || SILENT.test(t)) return;
    await this.send(chatId, t);
  }

  // ---- The agent's tools (bluechatbox_send, _send_file, _choices, _react) ------------------------------
  private async toolRequest(op: string, args: any): Promise<string> {
    const c = this.client, chat = this.creds?.ownerChatId;
    if (!c || !chat) throw new Error("BlueChatBox isn't connected.");
    if (op === "ping") return "ok";
    if (op === "send") {
      const text = String(args.text ?? "").trim();
      if (!text) throw new Error("Nothing to send.");
      await this.send(chat, text);
      return "Sent to your owner in BlueChatBox.";
    }
    if (op === "send_file") {
      const f = readLocalFile(String(args.path ?? ""), typeof args.cwd === "string" ? args.cwd : this.config.cwd || process.cwd());
      await c.call("send_file", { chat_id: chat, data_base64: f.data, filename: f.filename, ...(f.mime ? { mime_type: f.mime } : {}), ...(args.caption ? { caption: String(args.caption) } : {}) });
      return `Sent ${f.filename} to your owner in BlueChatBox.`;
    }
    if (op === "choices") {
      const list = (Array.isArray(args.choices) ? args.choices : []).map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 6);
      if (list.length < 2) throw new Error("Give 2 to 6 answers.");
      this.choices = list;
      return "The buttons will appear under your reply. Now write the question in your reply.";
    }
    if (op === "react") {
      if (!this.lastInbound) throw new Error("There's no BlueChatBox message to react to yet.");
      await c.call("react_to_message", { message_id: this.lastInbound, emoji: String(args.emoji ?? "👍") });
      return `Reacted with ${args.emoji}.`;
    }
    throw new Error(`Unknown request ${op}`);
  }

  // ---- Typing and activity -----------------------------------------------------------------------------
  protected override onPromptStart(chatId: string, sessionId: string, messageId?: string): void {
    this.activeSession = sessionId;
    if (!this.typing || chatId !== this.creds?.ownerChatId) return;
    this.beginRun(sessionId, messageId);
    const t = this.typing;
    this.typingSince = Date.now();
    t.status = undefined;
    void t.set(true);
    clearInterval(this.typingTimer);
    this.typingTimer = setInterval(() => { if (Date.now() - this.typingSince < 30 * 60_000) void t.set(true); }, 4000);
  }

  protected override onPromptEnd(chatId: string, sessionId: string): void {
    if (this.activeSession === sessionId) this.activeSession = undefined;
    this.choices = undefined;
    const r = this.run?.sessionId === sessionId ? this.run : undefined;
    if (r) this.run = undefined;
    void this.finishStreams(chatId).then(() => r && this.finishRun(r, r.state ?? "done"));
    this.stopTyping();
  }

  protected override onTaskLifecycle(ev: ChannelTaskLifecycleEvent): void {
    const r = this.run;
    if (!r || r.sessionId !== ev.sessionId) return;
    if (ev.type === "cancelled") r.state = "stopped";
    else if (ev.type === "failed") r.state = "failed";
  }

  // ---- Task cards ----------------------------------------------------------------------------------------
  private inboundText = new Map<string, string>();   // message id -> its text, for the card's title
  private cardText(r: Run, st: string) {
    if (st === "running") return `⏳ Working on: ${r.title}`;
    const mins = Math.max(1, Math.round((Date.now() - r.started) / 60000));
    return `${({ done: "✓ Done", stopped: "■ Stopped", failed: "✕ Failed" } as Record<string, string>)[st] ?? "✓ Done"}: ${r.title} · ${mins} min`;
  }
  private cardTask(r: Run, st: string) {
    return { id: r.id, title: r.title, status: st, started_at: new Date(r.started).toISOString(), ...(st === "running" && r.step ? { step: r.step } : {}) };
  }
  private async editCard(r: Run, st: string, strict = false) {
    if (!r.card || !this.client) return;
    try { await this.client.call("edit_message", { message_id: r.card, content: this.cardText(r, st), task: this.cardTask(r, st) }); }
    catch (e) { if (strict) throw e; }
  }
  private beginRun(sessionId: string, messageId?: string) {
    if (this.run || !this.client || !this.creds?.ownerChatId) return;
    const c = this.client, chat = this.creds.ownerChatId;
    const text = messageId ? this.inboundText.get(messageId) : undefined;
    const r: Run = { id: `qwen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, sessionId,
      title: titleFrom(text ?? "") ?? "Your request", started: Date.now(), step: "", sent: "" };
    this.run = r;
    if (!this.tasksOn) return;
    r.cardTimer = setTimeout(async () => {
      if (this.run !== r || this.pendingFor(chat)) return;   // waiting on the owner's answer: no card
      try { r.card = messageIdOf(await c.call("send_message", { chat_id: chat, content: this.cardText(r, "running"), task: this.cardTask(r, "running") })); r.sent = r.step; }
      catch { return; }
      if (r.card) this.e2e?.noteChat(r.card, chat);   // so its edits follow if encryption is switched on
      if (this.run !== r) { await this.editCard(r, r.state ?? "done"); return; }
      r.stepTimer = setInterval(() => { if (this.run === r && r.step !== r.sent) { r.sent = r.step; void this.editCard(r, "running"); } }, 5000);
    }, 20000);
  }
  private async finishRun(r: Run, st: "done" | "stopped" | "failed") {
    clearTimeout(r.cardTimer); clearInterval(r.stepTimer);
    await this.editCard(r, st);
  }
  private pendingFor(_chat: string) { return this.pending.size > 0; }

  private stopTyping() {
    clearInterval(this.typingTimer); this.typingTimer = undefined;
    void this.typing?.done();
  }

  override onToolCall(chatId: string, event: ToolCallEvent): void {
    if (this.cfg.showToolStatus === false || !this.typing || chatId !== this.creds?.ownerChatId || !this.typingTimer) return;
    if (/bluechatbox/i.test(`${event.title ?? ""} ${JSON.stringify(event.rawInput ?? {}).slice(0, 200)}`)) return;   // its own tools: nothing to show
    // ACP's tool kind says what it does; the title (a command line, a path or the tool's name) is the fallback.
    const byKind = ({ execute: "bash", edit: "edit", read: "read", search: "grep", fetch: "fetch", delete: "edit", move: "edit" } as Record<string, string>)[event.kind];
    const st = event.kind === "search" && /web|internet|google/i.test(event.title ?? "") ? "Searching the web" : byKind ? toolStatus(byKind) : toolStatus(event.title);
    if (st) { void this.typing.activity(st); if (this.run) this.run.step = st; }
  }

  // ---- Streaming replies ---------------------------------------------------------------------------------
  // One message, edited as the reply grows (the app shows no "edited" label for streaming edits). A reply
  // longer than one message continues in the next one.
  protected override onResponseChunk(chatId: string, chunk: string, sessionId: string, segment?: ChannelOutputSegmentContext): void {
    if (this.cfg.streaming === false || this.isProactivePromptTurn(sessionId)) return;
    const key = segment?.segmentId ?? sessionId;
    let s = this.streams.get(key);
    if (!s) { s = { chat: chatId, text: "", shown: "", at: 0, chain: Promise.resolve(), hold: !!this.choices?.length }; this.streams.set(key, s); }
    s.text += chunk;
    if (s.hold) return;
    if (Date.now() - s.at >= STREAM_EDIT_MS) { s.at = Date.now(); const st = s; st.chain = st.chain.then(() => this.flush(st, false)).catch(() => {}); }
  }

  protected override async onResponseComplete(chatId: string, fullText: string, sessionId: string, segment?: ChannelOutputSegmentContext): Promise<void> {
    const key = segment?.segmentId ?? sessionId;
    const s = this.streams.get(key);
    this.streams.delete(key);
    if (s && !(s.hold && !s.mid)) {
      if (fullText) s.text = fullText;
      s.chain = s.chain.then(() => this.flush(s, true));
      await s.chain;
      return;
    }
    const t = String(fullText ?? s?.text ?? "").trim();
    if (!t || SILENT.test(t)) return;
    const buttons = this.choices; this.choices = undefined;
    await this.send(chatId, segment?.sourceLabel ? this.formatAttributedText(t, segment.sourceLabel) : t, buttons);
  }

  private async finishStreams(chatId: string) {
    for (const [key, s] of [...this.streams]) {
      if (s.chat !== chatId) continue;
      this.streams.delete(key);
      s.chain = s.chain.then(() => this.flush(s, true)).catch(() => {});
      await s.chain;
    }
  }

  private async flush(s: Stream, final: boolean): Promise<void> {
    let text = bcbBullets(s.text).trim();
    if (SILENT.test(text)) text = "";
    if (!final && !s.mid && (maybeSilent(text) || !/\w/.test(text))) return;   // could still become [SILENT], or only markup so far
    while (text.length > 3900) {
      const head = splitText(text)[0];
      await this.show(s, head, true);
      const rest = text.slice(text.indexOf(head) + head.length).trimStart();
      s.mid = undefined; s.shown = ""; s.text = rest; text = rest;
    }
    if (!text) { if (final && s.mid) await this.show(s, s.shown, true); return; }
    await this.show(s, text, final);
  }

  private async show(s: Stream, text: string, final: boolean): Promise<void> {
    const c = this.client;
    if (!c) return;
    if (!s.mid) {
      let r: any;
      try { r = await c.call("send_message", { chat_id: s.chat, content: text, ...(final ? {} : { streaming: true }) }); }
      catch (e: any) {
        if (final || !/streaming/i.test(String(e?.message))) throw e;
        r = await c.call("send_message", { chat_id: s.chat, content: text });   // an older server
      }
      s.mid = messageIdOf(r); s.shown = text;
      if (s.mid) this.e2e?.noteChat(s.mid, s.chat);
      return;
    }
    if (text === s.shown && !final) return;
    const args: any = { message_id: s.mid, content: text || s.shown, [final ? "streaming_done" : "streaming"]: true };
    for (let i = 0; ; i++) {
      try { await c.call("edit_message", args); s.shown = args.content; return; }
      catch (e) { if (!final || i >= 2) { if (final) throw e; return; } await sleep(1000 * (i + 1)); }
    }
  }

  // ---- Permission requests as tap buttons ---------------------------------------------------------------
  protected override async presentPermissionRequest(ctx: ChannelPermissionRequestContext): Promise<UserInputPresentationResult> {
    const chat = this.creds?.ownerChatId;
    if (!this.client || !chat || ctx.target.chatId !== chat || !ctx.decisions.length) return { kind: "unsupported" };
    const labels = ctx.decisions.map(d => d.label);
    try { await this.send(chat, `Qwen Code asks: ${ctx.title}`, labels); } catch { return { kind: "unsupported" }; }
    let offSettled = () => {};
    const entry: PendingChoice = {
      labels, anyText: false,
      pick: async (label: string) => {
        const d = ctx.decisions.find(x => x.label.trim().toLowerCase() === label.trim().toLowerCase());
        if (d) await ctx.respond(d.kind);
      },
      off: () => offSettled(),
    };
    this.pending.set(ctx.requestId, entry);
    offSettled = ctx.onSettled(() => { this.pending.delete(ctx.requestId); });
    return { kind: "presented" };
  }

  // Qwen Code's own questions to the user ("Which approach?"): one at a time, with the options as buttons.
  // A tap, or any typed answer, answers the question in front.
  protected override async presentUserInputRequest(ctx: ChannelUserInputRequestContext): Promise<UserInputPresentationResult> {
    const chat = this.creds?.ownerChatId;
    if (!this.client || !chat || ctx.target.chatId !== chat || !ctx.questions?.length) return { kind: "unsupported" };
    const answers: Record<string, string> = {};
    let i = 0, cancelled = false;
    const ask = async () => {
      const q = ctx.questions[i];
      const head = q.header && q.header !== q.question ? `**${q.header}**\n` : "";
      const opts = q.options.map(o => `• ${o.label}${o.recommended ? " (recommended)" : ""}${o.description ? ` — ${o.description}` : ""}`).join("\n");
      const tail = q.multiSelect ? "\n\nTap one, or type several separated by commas." : "";
      await this.send(chat, `${head}${q.question}${opts ? `\n\n${opts}` : ""}${tail}`, q.options.map(o => o.label).slice(0, 6));
      this.pending.set(ctx.requestId, entry);
    };
    let offSettled = () => {};
    const entry: PendingChoice = {
      labels: [], anyText: true,
      pick: async (text: string) => {
        const q = ctx.questions[i];
        const t = text.trim();
        const match = q.options.find(o => o.label.trim().toLowerCase() === t.toLowerCase());
        answers[q.answerKey] = match ? match.label : t;
        i++;
        if (i < ctx.questions.length && !cancelled) { await ask(); return; }
        offSettled();
        await ctx.respond({ outcome: { outcome: "selected", optionId: ctx.submitOptionId }, answers } as any);
      },
      off: () => offSettled(),
    };
    try { await ask(); } catch { this.pending.delete(ctx.requestId); return { kind: "unsupported" }; }
    offSettled = ctx.onSettled(() => { cancelled = true; this.pending.delete(ctx.requestId); });
    return { kind: "presented" };
  }

  /** A tap on one of the buttons above (or the same words typed): answers that request. */
  private async answerPending(text: string): Promise<boolean> {
    const t = text.trim().toLowerCase();
    for (const [id, p] of this.pending) {
      if (!p.anyText && !p.labels.some(l => l.trim().toLowerCase() === t)) continue;
      this.pending.delete(id);
      if (!p.anyText) p.off();
      await p.pick(text);
      return true;
    }
    return false;
  }

  // ---- Receiving -----------------------------------------------------------------------------------------
  private async onMessage(m: any, signal: AbortSignal) {
    const cr = this.creds!, c = this.client!;
    if (m.chat_id !== cr.ownerChatId) return;                              // the owner's chat only
    const sid = String(m.sender?.user_id ?? m.user_id ?? m.sender_id ?? "");
    if (!cr.ownerUserId || sid !== cr.ownerUserId) return;                 // pinned owner; anyone else: never
    if (m.sender?.is_agent || m.is_mine || m.from_self || m.is_ai) return; // our own echoes
    const id = String(m.id ?? m.message_id ?? `${m.chat_id}:${m.seq}`);
    if (this.seen.has(id)) return; this.seen.add(id); if (this.seen.size > 2000) this.seen.clear();
    // In an encrypted chat only a message decrypted here counts: a plain one there isn't the owner's word.
    const sealed = !!this.e2e && await this.e2e.pairOn();
    if (this.e2e && !(await this.e2e.inboundOk(m))) {
      if (Date.now() - this.plainSkipAt > 3600_000) {
        this.plainSkipAt = Date.now();
        try { await c.call("send_message", { chat_id: cr.ownerChatId, content: "A message here arrived without encryption, so I didn't read it. If it was yours (sent just before encryption was turned on), please send it again." }); } catch {}
      }
      return;
    }
    this.lastInbound = id;
    const { text, items } = parseAttachments(String(m.content ?? m.text ?? ""));
    if (!items.length && text && this.pending.size && await this.answerPending(text)) return;
    this.inboundText.set(id, text); if (this.inboundText.size > 50) this.inboundText.delete(this.inboundText.keys().next().value!);
    const attachments: NonNullable<Envelope["attachments"]> = [];
    const problems: string[] = [];
    for (const a of items) {
      const d = await downloadAttachment(a, signal);
      if (d.ok === false) { const f = d as { reason: string; name: string }; problems.push(f.reason === "too_large" ? `${f.name} is over 20 MB` : `${f.name} could not be downloaded`); continue; }
      const saved = (d as { saved: import("./media.js").Saved }).saved;
      const mime = saved.mime ?? "application/octet-stream";
      if (a.kind === "image" && IMAGE_MIMES.has(mime)) attachments.push({ type: "image", mimeType: mime, data: saved.data.toString("base64"), fileName: saved.name });
      else attachments.push({ type: mime.startsWith("audio/") ? "audio" : mime.startsWith("video/") ? "video" : a.kind === "image" ? "image" : "file", mimeType: mime, filePath: saved.path, fileName: saved.name });
    }
    if (problems.length) { try { await c.call("send_message", { chat_id: cr.ownerChatId, content: `I couldn't open: ${problems.join("; ")}.` }); } catch {} }
    if (!text && !attachments.length) return;
    // When the owner replies to a message, tell the agent which one (BlueChatBox sends only its id).
    let referencedText: string | undefined;
    const replyId = m.reply_to ?? m.reply_to_id ?? m.payload?.reply_to;
    if (replyId) {
      try {
        const found = extractMessages(await c.call("read_messages", { chat_id: cr.ownerChatId, limit: 100 }, signal)).find((x: any) => String(x.id) === String(replyId));
        if (found && (!sealed || this.e2e!.wasOpened(found))) { const b = parseAttachments(String(found.content ?? "")).text; referencedText = b ? excerpt(b, 500) : "a photo or file"; }
      } catch {}
    }
    const envelope: Envelope = {
      channelName: this.name, senderId: cr.ownerUserId!, senderName: cr.ownerName ?? "Owner", chatId: cr.ownerChatId!,
      text: text || "(sent a file)", messageId: id, isGroup: false, isMentioned: false, isReplyToBot: false,
      ...(referencedText ? { referencedText } : {}), ...(attachments.length ? { attachments } : {}),
    };
    this.handleInbound(envelope).catch(async e => {
      const detail = e?.data?.details ?? e?.data?.message;
      const why = excerpt(String(e?.message ?? e) + (typeof detail === "string" && detail ? ` (${detail})` : ""), 300);
      log(`couldn't pass a message to Qwen Code: ${why}`);
      this.stopTyping();
      try { await c.call("send_message", { chat_id: cr.ownerChatId, content: `Sorry, Qwen Code couldn't take that message: ${why}` }); } catch {}
    });
  }

  private async onChatEvent(ev: any) {
    if (ev?.type === "e2e.resync") { void this.resync(); return; }
    // In an encrypted chat, Stop counts only when the owner's device sent it encrypted ("owner.action").
    if (ev?.type === "owner.action") {
      const a = await this.e2e?.openAction(ev?.action_e2e);
      if (a?.kind === "task.stop" && typeof a.message_id === "string") await this.stop({ message_id: a.message_id });
      return;
    }
    if (ev?.type !== "task.stop") return;
    if (this.e2e && await this.e2e.pairOn()) return;
    await this.stop(ev);
  }

  /** Stop on a task card: cancels the run that card belongs to. */
  private async stop(ev: { task_id?: string; message_id?: string }) {
    const r = this.run;
    if (!r) return;
    if (ev.task_id ? ev.task_id !== r.id && ev.message_id !== r.card : ev.message_id !== r.card) return;
    r.state = "stopped";
    void this.editCard(r, "stopped");
    try { await this.requestActivePromptCancellation(r.sessionId, "cancel_command"); } catch {}
  }

  // ---- Encryption ------------------------------------------------------------------------------------------
  private async startE2e(signal: AbortSignal) {
    if (this.e2e?.active || !this.client || !this.creds || signal.aborted) return;
    this.e2eTried = Date.now();
    try {
      const e = new E2e(this.client, this.creds, { info: () => {}, warn: (t: string) => log(t) });
      await e.start(signal);
      if (!e.active || signal.aborted) { await e.release(); return; }
      this.e2e = e;
      void this.resync();
    } catch (e: any) { log(`encryption: ${excerpt(String(e?.message ?? e), 160)}`); }
  }

  // When the owner switches encryption on or off, the plugin confirms it is ready in the new mode.
  private async resync(items?: any[]) {
    const e = this.e2e;
    e?.forget();
    if (!e?.active || this.resyncBusy) return;
    this.resyncBusy = true;
    try {
      const list = Array.isArray(items) && items.length ? items : await e.resyncPending();
      for (const it of list) {
        const key = `${it.chat_id}|${it.since ?? ""}`;
        if (this.resynced.has(key)) continue;
        if (!(await e.prepareResync())) continue;   // not in the new encrypted chat yet: the owner's app adds us
        const r = this.run;
        if (r?.card && !r.state) await this.editCard(r, "running", true);
        await e.resyncDone(String(it.chat_id), it.since ? String(it.since) : undefined);
        this.resynced.add(key);
      }
    } catch (err: any) { log(`encryption: ${excerpt(String(err?.message ?? err), 160)}`); }
    finally { this.resyncBusy = false; }
  }

  private async pollLoop(signal: AbortSignal) {
    // The long poll gets a connection of its own, so replies and typing sent meanwhile can't hold it up.
    const cr = this.creds!, c = new BcbClient(cr);
    try { await c.call("set_capabilities", { side_chats: false, scheduled: false, long_tasks: true, plugin: "qwen-bluechatbox", plugin_version: PLUGIN_VERSION, e2e_signed_off: true }, signal); } catch {}
    await this.startE2e(signal);
    const after: Record<string, number> = { ...(cr.cursors ?? {}) };
    if (!Object.keys(after).length) {
      // First start: begin from now, so old messages aren't answered again.
      try {
        for (const m of extractMessages(await c.call("wait_for_messages", { timeout_seconds: 1 }, signal))) after[m.chat_id] = Math.max(after[m.chat_id] ?? 0, m.seq ?? 0);
        cr.cursors = { ...after }; saveCreds(cr);
      } catch {}
    }
    let backoff = 1000;
    while (!signal.aborted) {
      // Another process was still letting go of the encryption state when this one started: try again.
      if (!this.e2e?.active && Date.now() - this.e2eTried > 60000) await this.startE2e(signal);
      try {
        const r: any = await c.call("wait_for_messages", {
          after_seq_by_chat: after, timeout_seconds: 25, include_chat_events: true,
          ...(typeof cr.eventsAfter === "number" ? { chat_events_after: cr.eventsAfter } : {}),
        }, signal);
        backoff = 1000;
        if (signal.aborted) return;
        for (const ev of r?.chat_events ?? []) { try { await this.onChatEvent(ev); } catch {} }
        if (Array.isArray(r?.e2e_resync) && r.e2e_resync.length) void this.resync(r.e2e_resync);
        if (typeof r?.chat_events_after === "number") cr.eventsAfter = r.chat_events_after;
        for (const m of extractMessages(r)) {
          if (m.chat_id) after[m.chat_id] = Math.max(after[m.chat_id] ?? 0, m.seq ?? 0);
          try { await this.onMessage(m, signal); } catch (e: any) { if (!signal.aborted) log(excerpt(String(e?.message ?? e), 160)); }
        }
        cr.cursors = { ...after };
        try { saveCreds(cr); } catch {}
      } catch (e: any) {
        if (signal.aborted) return;
        log(`reconnecting (${excerpt(String(e?.message ?? e), 120)})`);
        await sleep(backoff); backoff = Math.min(backoff * 2, 30000);
      }
    }
  }
}
