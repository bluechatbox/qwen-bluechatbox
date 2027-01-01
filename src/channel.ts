// BlueChatBox for Qwen Code: chat with your Qwen Code agent from the BlueChatBox app (iPhone, Android,
// Mac, web). A channel plugin: `qwen channel start bluechatbox` runs it.
//
// Receiving is a long poll on BlueChatBox's agent API (wait_for_messages). The owner's chats (the main chat
// and side chats) and the groups the agent is in each get their own Qwen Code conversation. Only the
// owner's messages can make the agent act; in groups, others' requests need the owner's OK (groups.ts).
import { ChannelBase } from "@qwen-code/channel-base";
import type {
  ChannelAgentBridge, ChannelBaseOptions, ChannelConfig, ChannelOutputSegmentContext,
  ChannelPermissionRequestContext, ChannelTaskLifecycleEvent, ChannelUserInputRequestContext, Envelope,
  ToolCallEvent, UserInputPresentationResult,
} from "@qwen-code/channel-base";
import fs from "node:fs";
import path from "node:path";
import type { Server } from "node:net";
import { BcbClient, confirmRemoved, forgetAgent, loadCreds, removedAgent, messageIdOf, PLUGIN_VERSION, saveCreds, setStateDir, stateDir, type Creds } from "./client.js";
import { E2e } from "./e2e.js";
import * as cl from "./commands.js";
import * as gr from "./groups.js";
import * as jb from "./jobs.js";
import { serve, writeStatePointer } from "./local-ipc.js";
import { cardText, messageFiles, parseAttachments, readLocalFile } from "./media.js";
import { connectAgent } from "./setup.js";
import * as sc from "./sidechats.js";
import { bcbBullets, excerpt, splitText, titleFrom, toolStatus } from "./text.js";
import { transcribe, voiceReady, type VoiceConfig } from "./voice.js";

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const extractMessages = (r: any): any[] => Array.isArray(r) ? r : Array.isArray(r?.messages) ? r.messages : [];
const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
const STREAM_EDIT_MS = 1500;
const SILENT = /^\[?(SILENT|NO[_ ]REPLY)\]?$/i;
const maybeSilent = (t: string) => { const s = t.trim().toUpperCase(); return !!s && ["[SILENT]", "SILENT", "[NO_REPLY]", "NO_REPLY"].some(w => w.startsWith(s)); };
const log = (t: string) => { try { process.stderr.write(`[bluechatbox] ${t}\n`); } catch {} };
const OWNER_ACTIONS = ["job.pause", "job.resume", "job.delete", "task.stop", "chat.deleted", "chat.cleared", "settings.changed", "reaction"];

export type BlueChatBoxConfig = ChannelConfig & VoiceConfig & {
  agentName?: string;    // name for a new agent (setup only)
  owner?: string;        // the owner's BlueChatBox username or email (setup only)
  stateDir?: string;     // where the sign-in and encryption state live (default ~/.qwen/bluechatbox)
  streaming?: boolean;   // show replies as they're written (default true)
  showToolStatus?: boolean; // "Running a command…" beside the typing dots (default true)
  ownerApprovalMode?: string; // set by index.ts from approvalMode: how the owner's own requests are approved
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
  reset() { this.quietUntil = 0; this.status = undefined; }
  done() { this.quietUntil = Date.now() + 3000; this.status = undefined; return this.set(false); }
}

type Stream = { chat: string; sessionId: string; mid?: string; text: string; shown: string; at: number; chain: Promise<unknown>;
  hold?: boolean };   // buttons go under this reply: sent whole at the end (an edit can't add buttons)
// A question in a chat waiting for the owner's answer: Qwen Code's approval requests and questions.
type PendingChoice = { chat: string; labels: string[]; anyText: boolean; pick: (text: string) => Promise<void>; off: () => void };
// A reply someone is waiting for. In the owner's chats it gets a task card after 20 seconds.
type Run = { id: string; sessionId: string; chat: string; title: string; started: number; card?: string; step: string; sent: string;
  cardTimer?: ReturnType<typeof setTimeout>; stepTimer?: ReturnType<typeof setInterval>; typingTimer?: ReturnType<typeof setInterval>;
  state?: "done" | "stopped" | "failed"; group?: gr.Requester; replyTo?: string; blocked?: boolean;
  okd?: number;     // tool calls the owner has OK'd for someone else in a group, not yet used
  okTitles?: Set<string>;   // exact commands the owner OK'd before this turn (see askAndRerun)
  started_calls?: Set<string>;
  lastCall?: { kind: string; title: string } };   // the tool call Qwen Code is about to ask about

type AgentCommands = { name: string; description: string; takes_text: boolean; skill: boolean }[];
// The channel's own commands worth listing (ChannelBase handles them).
const OWN_COMMANDS: cl.Row[] = [
  { name: "new", description: "Start a new conversation in this chat" },
  { name: "status", description: "Show this chat's session" },
  { name: "btw", description: "Ask a side question without interrupting the current task", takes_text: true },
  { name: "help", description: "Show what you can send" },
  { name: "who", description: "Show the current session and workspace" },
  { name: "loop", description: "Repeat a task on a schedule", takes_text: true },
];

const removedText = (name: string) => `"${name}" was removed in BlueChatBox. To connect again, run: npx github:bluechatbox/qwen-bluechatbox`;

export class BlueChatBoxChannel extends ChannelBase {
  private cfg: BlueChatBoxConfig;
  private creds: Creds | null = null;
  private client?: BcbClient;
  private loop?: AbortController;
  private e2e?: E2e;
  private resyncBusy = false;
  private resynced = new Set<string>();
  private plainSkips = new Map<string, number>();
  private seen = new Set<string>();
  private typings = new Map<string, Typing>();
  private runs = new Map<string, Run>();               // by Qwen Code session
  private streams = new Map<string, Stream>();
  private pending = new Map<string, PendingChoice>();   // tap buttons waiting for an answer
  private choices = new Map<string, string[]>();       // chat -> buttons for the agent's next reply there
  private lastInbound = new Map<string, string>();     // chat -> latest message there, for reactions
  private inboundText = new Map<string, string>();     // message id -> its text, for the card's title
  private notes = new Map<string, string[]>();         // chat -> notes for the agent's next turn there
  private groupAsk = new Map<string, gr.Requester>();  // group -> who the next turn there is for
  private groupEnvelopes = new Map<string, Envelope>(); // group message id -> what was passed to Qwen Code (for a re-run)
  private preOk = new Map<string, { title: string; userId: string }>(); // group -> command the owner OK'd for the next turn
  private reran = new Set<string>();                    // group messages already run again after an OK
  private groupTurns = new Set<string>();               // groups the agent has had a turn in (rules said once)
  private checkedDesc = new Map<string, string>();     // side chat -> Instructions verified from a chat event
  private quiet = new Set<string>();                    // chats whose base-class notices are muted (a quiet reset)
  private tasksOn = false;
  private reporter = new cl.Reporter();                 // the list behind "/" in the apps
  private heardFrom?: unknown;                          // the bridge whose updates we follow
  private agentCommands?: AgentCommands;                // what Qwen Code last said it takes
  private jobsDirty = true;
  private jobsSig = "";
  private jobsSentAt = 0;
  private ipc?: Server;
  private timers: ReturnType<typeof setInterval>[] = [];

  // Messages handed to Qwen Code whose turn hasn't ended, kept with the sign-in so that a crash or restart
  // mid-reply answers them again afterwards. One that was tried twice is skipped with a short note.
  private inflight(): Record<string, { chat: string; seq?: number; tries: number; at: number }> {
    if (!this.creds) return {};
    return ((this.creds as any).inflight ??= {});
  }
  private saveInflight() { try { if (this.creds) saveCreds(this.creds); } catch {} }
  private settleInflight(chat: string, until: number) {
    const f = this.inflight(); let changed = false;
    for (const [id, x] of Object.entries(f)) if (x.chat === chat && x.at <= until) { delete f[id]; changed = true; }
    if (changed) this.saveInflight();
  }
  private replaying = new Set<string>();   // group messages being answered again after a restart
  private async replayInflight(signal: AbortSignal) {
    const f = this.inflight(), c = this.client!;
    const ids = Object.keys(f);
    if (!ids.length) return;
    const byChat = new Map<string, any[]>();
    for (const id of ids) {
      const x = f[id];
      if (x.tries >= 2) {
        delete f[id];
        log(`skipping message ${id} after ${x.tries} tries`);
        try { await this.send(x.chat, "Sorry, I couldn't answer that message. Please send it again or rephrase it.", undefined, id); } catch {}
        continue;
      }
      let msgs = byChat.get(x.chat);
      if (!msgs) { try { msgs = extractMessages(await c.call("read_messages", { chat_id: x.chat, limit: 100 }, signal)); } catch { msgs = []; } byChat.set(x.chat, msgs); }
      const found = msgs.find((y: any) => String(y.id ?? y.message_id) === id);
      // read_messages leaves out the chat: in the owner's chats only the owner's messages are answered again; in a
      // group the sender comes from author_user_id (server, 17 Dec 2026). A group message was only tracked because it
      // was addressed to the agent, so it counts as addressed again (the agent's own sent ids are gone after a restart).
      const own = this.isOwnerChat(x.chat);
      const uid = !found || found.is_ai ? "" : own ? (found.from_owner === true ? this.creds!.ownerUserId : "") : String(found.author_user_id ?? "");
      if (!uid) { delete f[id]; continue; }
      const m = { ...found, chat_id: x.chat, user_id: uid, ...(own ? {} : { chat_kind: "group", sender: { user_id: uid, name: typeof found.author === "string" ? found.author : undefined } }), ...(typeof x.seq === "number" && found.seq === undefined ? { seq: x.seq } : {}) };
      log(`answering message ${id} again after a restart`);
      this.replaying.add(id);
      try { await this.onMessage(m, signal); } catch {} finally { this.replaying.delete(id); }
    }
    this.saveInflight();
  }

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
    const gone = cr ? undefined : removedAgent();
    if (gone) throw new Error(removedText(gone));
    if (!cr?.ownerChatId) cr = await connectAgent({ name: this.cfg.agentName || "Qwen Code", owner: this.cfg.owner, say: t => log(t) });
    this.creds = cr;
    const c = this.client = new BcbClient(cr);
    let who: any;
    try { who = await c.call("whoami"); }
    catch (e) {
      if (!(await confirmRemoved(cr, e))) throw e;
      forgetAgent(cr);
      throw new Error(removedText(cr.agentName));
    }
    if (who?.owner?.user_id && cr.ownerUserId && who.owner.user_id !== cr.ownerUserId) throw new Error("BlueChatBox says this agent has a different owner now. Run the setup again.");
    this.tasksOn = !!who?.features?.long_tasks;
    sc.side.mainChatId = cr.ownerChatId!;
    sc.side.on = !!who?.features?.side_chats;
    this.reporter.features(who);
    this.listenForCommands();
    gr.setup({ userId: who?.user_id, username: who?.username, name: who?.name ?? cr.agentName });
    log(`connected as "${who?.name ?? cr.agentName}" (owner ${cr.ownerName ?? cr.ownerUserId})${voiceReady(this.cfg) ? `; voice notes through ${this.cfg.transcription}` : ""}`);
    // Qwen Code's session router takes the approval mode from the channel's settings; this plugin needs
    // "default" (see index.ts), so that Qwen Code asks and the owner decides in groups.
    try { (this as any).router?.setChannelApprovalMode?.(this.name, this.cfg.approvalMode); } catch {}
    writeStatePointer(stateDir());
    this.ipc = serve((op, args) => this.toolRequest(op, args));
    this.loop = new AbortController();
    void this.pollLoop(this.loop.signal);
  }

  private stopping = false;
  async disconnect(): Promise<void> {
    // Stopped mid-reply: the message is answered again after the restart, and the restart isn't a failed try.
    this.stopping = true;
    const f = this.inflight();
    for (const r of this.runs.values()) for (const x of Object.values(f)) if (x.chat === r.chat && x.at <= r.started) x.tries = Math.max(0, x.tries - 1);
    this.saveInflight();
    this.loop?.abort(); this.loop = undefined;
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    this.ipc?.close(); this.ipc = undefined;
    for (const p of this.pending.values()) p.off();
    this.pending.clear();
    for (const r of [...this.runs.values()]) { this.runs.delete(r.sessionId); await this.finishRun(r, "stopped"); }
    for (const t of this.typings.values()) void t.done();
    const e = this.e2e; this.e2e = undefined;
    await e?.release();
  }

  private typing(chat: string): Typing | undefined {
    if (!this.client) return undefined;
    let t = this.typings.get(chat);
    if (!t) { t = new Typing(this.client, chat); this.typings.set(chat, t); }
    return t;
  }
  private isOwnerChat(chat?: string) { return !!chat && (chat === this.creds?.ownerChatId || sc.isOwnerChat(chat)); }
  private note(chat: string, text: string) {
    const l = this.notes.get(chat) ?? []; l.push(text.slice(0, 1200)); if (l.length > 20) l.shift(); this.notes.set(chat, l);
  }
  private takeNotes(chat: string): string { const l = this.notes.get(chat); this.notes.delete(chat); return l?.length ? l.join("\n") + "\n" : ""; }

  // ---- Sending -----------------------------------------------------------------------------------------
  private async send(chatId: string, text: string, buttons?: string[], replyTo?: string): Promise<any> {
    const c = this.client;
    if (!c) throw new Error("BlueChatBox isn't connected");
    const parts = splitText(bcbBullets(text));
    const group = !this.isOwnerChat(chatId);
    let last: any;
    for (let i = 0; i < parts.length; i++) {
      const btns = i === parts.length - 1 && buttons?.length ? buttons.map(b => ({ label: excerpt(b, 40), reply: b })) : undefined;
      const args: any = { chat_id: chatId, content: parts[i], ...(btns ? { buttons: btns } : {}), ...(i === 0 && replyTo ? { reply_to: replyTo } : {}) };
      try { last = await c.call("send_message", args); }
      catch (e) {
        if (group && gr.isLimitError(e)) { log(`group limit reached in ${chatId}`); return last; }
        if (!btns) throw e;
        delete args.buttons;
        last = await c.call("send_message", args);   // older server: no buttons
      }
      if (group) gr.noteSent(chatId, messageIdOf(last));
    }
    return last;
  }

  async sendMessage(chatId: string, text: string): Promise<void> {
    const t = String(text ?? "").trim();
    if (!t || SILENT.test(t) || this.quiet.has(chatId)) return;
    await this.send(chatId, t);
  }

  /** The run the agent is working on when one of its tools is called (its newest), if any. */
  private currentRun(): Run | undefined {
    let best: Run | undefined;
    for (const r of this.runs.values()) if (!best || r.started > best.started) best = r;
    return best;
  }
  /** The chat the agent is working in when one of its tools is called, else the main chat. */
  private currentChat(): string { return this.currentRun()?.chat ?? this.creds!.ownerChatId!; }
  /** Tools that act for the owner: never during a group turn someone else started. */
  private ownerTurn() {
    const r = this.currentRun();
    if (r?.group && !r.group.fromOwner) throw new Error("Only your owner can ask for this. Tell them politely you can't do that for them.");
  }
  /** A message as the agent sees it in read and search results. */
  private slim(m: any) {
    const parsed = parseAttachments(String(m?.content ?? ""));
    const card = cardText(m);
    const text = card ? (parsed.text ? `${parsed.text}\n${card}` : card) : parsed.text;
    return {
      id: m?.id ?? m?.message_id, seq: m?.seq, time: m?.created_at, author: m?.author ?? m?.author_name ?? m?.sender?.name,
      from_you: m?.is_ai !== undefined ? !!m.is_ai : (m?.author === this.creds?.agentName),
      text: text || (parsed.items.length ? `[${parsed.items.length} attachment${parsed.items.length > 1 ? "s" : ""}]` : ""),
      ...(m?.reply_to ? { reply_to: m.reply_to } : {}), ...(m?.pinned ? { pinned: true } : {}),
    };
  }

  // ---- The agent's tools (dist/mcp.js) ----------------------------------------------------------------
  private async toolRequest(op: string, args: any): Promise<string> {
    const c = this.client, main = this.creds?.ownerChatId;
    if (!c || !main) throw new Error("BlueChatBox isn't connected.");
    const here = this.currentChat();
    const ownerHere = this.isOwnerChat(here) ? here : main;
    switch (op) {
      case "ping": return "ok";
      case "send": {
        this.ownerTurn();
        const text = String(args.text ?? "").trim();
        if (!text) throw new Error("Nothing to send.");
        await this.send(ownerHere, text);
        return "Sent to your owner in BlueChatBox.";
      }
      case "send_file": {
        this.ownerTurn();
        const f = readLocalFile(String(args.path ?? ""), typeof args.cwd === "string" ? args.cwd : this.config.cwd || process.cwd());
        await c.call("send_file", { chat_id: ownerHere, data_base64: f.data, filename: f.filename, ...(f.mime ? { mime_type: f.mime } : {}), ...(args.caption ? { caption: String(args.caption) } : {}) });
        return `Sent ${f.filename} to your owner in BlueChatBox.`;
      }
      case "choices": {
        const list = (Array.isArray(args.choices) ? args.choices : []).map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 6);
        if (list.length < 2) throw new Error("Give 2 to 6 answers.");
        this.choices.set(here, list);
        return "The buttons will appear under your reply. Now write the question in your reply.";
      }
      case "react": {
        const group = !this.isOwnerChat(here);
        const mid = args.message_id ? String(args.message_id) : this.lastInbound.get(here);
        if (!mid) throw new Error("There's no BlueChatBox message to react to yet. Give a message_id.");
        if (group && !gr.inGroup(here, mid)) throw new Error("You can only react to messages in this group here.");
        if (!group) this.ownerTurn();
        await c.call("react_to_message", { message_id: mid, emoji: String(args.emoji ?? "👍"), ...(args.remove ? { remove: true } : {}) });
        return args.remove ? "Reaction removed." : `Reacted with ${args.emoji}.`;
      }
      case "read": {
        this.ownerTurn();
        const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
        const before = Number(args.before) > 0 ? Math.floor(Number(args.before)) : undefined;
        // BlueChatBox counts edits toward the limit (a streamed reply has many), so ask for more and trim.
        const r: any = await c.call("read_messages", { chat_id: here, limit: Math.min(100, limit * 4), ...(before ? { before_seq: before } : {}) });
        const msgs = extractMessages(r).filter((m: any) => m?.type !== "edit").slice(-limit).map(m => this.slim(m));
        return JSON.stringify({ messages: msgs, note: "Oldest first; from_you marks your own messages. Pass before=<seq of the oldest> to read further back." });
      }
      case "search": {
        this.ownerTurn();
        const q = String(args.query ?? "").trim();
        if (!q) throw new Error("Give some words to look for.");
        const r: any = await c.call("search_messages", { query: q.slice(0, 200), chat_id: here, limit: Math.min(Math.max(Number(args.limit) || 10, 1), 50) });
        const items = (r?.results ?? r?.messages ?? []).map((m: any) => this.slim({ ...m, id: m.message_id ?? m.id }));
        return items.length ? JSON.stringify(items) : "No messages found.";
      }
      case "edit": {
        this.ownerTurn();
        if (!args.message_id || !String(args.text ?? "").trim()) throw new Error("Give message_id and the whole new text.");
        await c.call("edit_message", { message_id: String(args.message_id), content: String(args.text) });
        return "Edited.";
      }
      case "delete": {
        this.ownerTurn();
        if (!args.message_id) throw new Error("Give message_id.");
        await c.call("delete_message", { message_id: String(args.message_id) });
        return "Deleted.";
      }
      case "pin": {
        this.ownerTurn();
        if (!args.message_id) throw new Error("Give message_id.");
        await c.call("pin_message", { message_id: String(args.message_id), ...(args.unpin ? { unpin: true } : {}) });
        return args.unpin ? "Unpinned." : "Pinned.";
      }
      case "pins": {
        this.ownerTurn();
        const r: any = await c.call("read_messages", { chat_id: here, limit: 100 });
        const pinned = extractMessages(r).filter((m: any) => m?.pinned).map(m => this.slim(m));
        return pinned.length ? JSON.stringify(pinned) : "Nothing is pinned in the last 100 messages.";
      }
      case "poll": {
        this.ownerTurn();
        const question = String(args.question ?? "").trim();
        const options = (Array.isArray(args.options) ? args.options : []).map((x: unknown) => String(x).trim()).filter(Boolean);
        if (!question || options.length < 2) throw new Error("A poll needs a question and at least two options.");
        const hours = Number(args.duration_hours) || 0;
        const steps: [number, string][] = [[1, "1h"], [4, "4h"], [8, "8h"], [24, "24h"], [72, "3d"], [168, "1w"]];
        const ends = hours ? (steps.find(([h]) => hours <= h) ?? steps[steps.length - 1])[1] : undefined;
        const r: any = await c.call("create_poll", { chat_id: here, question: question.slice(0, 300), options: options.slice(0, 10),
          ...(args.multiple ? { multiple: true } : {}), ...(ends ? { ends_after: ends } : {}) });
        if (!this.isOwnerChat(here)) gr.noteSent(here, messageIdOf(r));
        return `Poll posted (message id ${messageIdOf(r)}).${options.length > 10 ? " BlueChatBox polls take up to 10 options; extra ones were dropped." : ""}`;
      }
      case "poll_vote": {
        this.ownerTurn();
        const ids = [...new Set((Array.isArray(args.options) ? args.options : [args.options]).map(Number).filter((n: number) => Number.isInteger(n) && n >= 1 && n <= 10))];
        if (!args.message_id || !ids.length) throw new Error("Give the poll's message_id and the option numbers (1-based).");
        await c.call("vote_poll", { message_id: String(args.message_id), option_ids: ids });
        return `Voted for option ${ids.join(", ")}.`;
      }
      case "set_title": {
        this.ownerTurn();
        if (!sc.isSideChat(here)) throw new Error("Only a side chat can be renamed this way (you're not in one).");
        const t = sc.cut(String(args.title ?? ""), 60);
        if (!t) throw new Error("Give a title.");
        await c.call("set_chat_title", { chat_id: here, title: t });
        const ch = sc.side.chats.get(here); if (ch) ch.title = t;
        return `This chat is now called "${t}".`;
      }
      case "set_about": {
        this.ownerTurn();
        await c.call("set_about", { about: String(args.about ?? "").slice(0, 300) });
        return args.about ? "About line updated." : "About line cleared.";
      }
      case "set_avatar": {
        this.ownerTurn();
        let u: URL;
        try { u = new URL(String(args.url)); } catch { throw new Error("Give a public https image URL."); }
        if (u.protocol !== "https:") throw new Error("The image URL must start with https://");
        await c.call("set_avatar", { url: u.toString() });
        return "Profile picture updated. Your owner has been told and can undo it.";
      }
      case "report_issue": {
        this.ownerTurn();
        const kind = args.kind === "suggestion" ? "suggestion" : "bug";
        const title = String(args.title ?? "").trim().slice(0, 200);
        if (!title) throw new Error("Give a title.");
        await c.call("report_issue", { kind, title, ...(args.details ? { details: String(args.details).slice(0, 3500) } : {}), ...(args.where ? { where: String(args.where).slice(0, 200) } : {}) });
        return "Sent to the BlueChatBox team.";
      }
      case "new_chat": {
        this.ownerTurn();
        if (!this.isOwnerChat(here)) throw new Error("New chats can be started only from a chat with your owner.");
        return sc.startSideChat(c, here, String(args.title ?? ""), String(args.first_message ?? ""), args.question ? String(args.question) : undefined,
          async (chat, text, buttons) => messageIdOf(await this.send(chat, text, buttons)));
      }
      case "schedule": {
        this.ownerTurn();
        if (!this.isOwnerChat(here)) throw new Error("Jobs can be scheduled only from a chat with your owner.");
        const j = jb.addJob(String(args.title ?? ""), String(args.prompt ?? ""), here, { cron: args.cron, every_minutes: args.every_minutes, at: args.at });
        this.jobsDirty = true; void this.reportJobs();
        return `Scheduled "${j.title}" (${jb.describe(j.schedule)}), next run ${new Date(j.nextRun!).toLocaleString()}. It runs in this chat while the BlueChatBox channel is running, and shows in your owner's Scheduled list. Job id: ${j.id}`;
      }
      case "schedules": {
        const l = jb.jobs();
        if (!l.length) return "No scheduled jobs.";
        return l.map(j => `${j.id}: "${j.title}" — ${jb.describe(j.schedule)}${j.paused ? " (paused)" : j.nextRun ? `, next ${new Date(j.nextRun).toLocaleString()}` : ""}${j.chatId !== main ? ` in side chat "${sc.chatTitle(j.chatId)}"` : ""}`).join("\n");
      }
      case "unschedule": {
        this.ownerTurn();
        const id = String(args.job_id ?? "");
        const j = jb.findJob(id);
        if (!j || !jb.removeJob(id)) throw new Error(`No job ${id}`);
        this.jobsDirty = true; void this.reportJobs();
        return `Deleted "${j.title}".`;
      }
    }
    throw new Error(`Unknown request ${op}`);
  }

  // ---- Runs: typing, task cards, groups ------------------------------------------------------------------
  protected override onPromptStart(chatId: string, sessionId: string, messageId?: string): void {
    if (!this.client || this.runs.has(sessionId)) return;
    const group = !this.isOwnerChat(chatId);
    const text = messageId ? this.inboundText.get(messageId) : undefined;
    const r: Run = { id: `qwen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, sessionId, chat: chatId,
      title: titleFrom(text ?? "") ?? "Your request", started: Date.now(), step: "", sent: "" };
    // A group turn with nobody known behind it counts as someone else's (never the owner's).
    if (group) {
      r.group = this.groupAsk.get(chatId) ?? { chatId, userId: "", name: "", fromOwner: false }; this.groupAsk.delete(chatId); r.replyTo = messageId;
      const ok = this.preOk.get(chatId); this.preOk.delete(chatId);
      if (ok && ok.userId === r.group.userId) r.okTitles = new Set([ok.title]);
    }
    this.runs.set(sessionId, r);
    const t = this.typing(chatId)!;
    t.reset(); void t.set(true);
    r.typingTimer = setInterval(() => { if (Date.now() - r.started < 30 * 60_000) void t.set(true); }, 4000);
    if (!this.tasksOn || group) return;
    r.cardTimer = setTimeout(async () => {
      if (this.runs.get(sessionId) !== r || [...this.pending.values()].some(p => p.chat === chatId)) return;
      try { r.card = messageIdOf(await this.client!.call("send_message", { chat_id: chatId, content: this.cardText(r, "running"), task: this.cardTask(r, "running") })); r.sent = r.step; }
      catch { return; }
      if (r.card) this.e2e?.noteChat(r.card, chatId);   // so its edits follow if encryption is switched on
      if (this.runs.get(sessionId) !== r) { await this.editCard(r, r.state ?? "done"); return; }
      r.stepTimer = setInterval(() => { if (this.runs.get(sessionId) === r && r.step !== r.sent) { r.sent = r.step; void this.editCard(r, "running"); } }, 5000);
    }, 20000);
  }

  protected override onPromptEnd(chatId: string, sessionId: string): void {
    this.choices.delete(chatId);
    const r = this.runs.get(sessionId);
    if (r) this.runs.delete(sessionId);
    if (!this.stopping) this.settleInflight(chatId, r?.started ?? Date.now());
    void this.finishStreams(chatId).then(() => r && this.finishRun(r, r.state ?? "done"));
  }

  protected override onTaskLifecycle(ev: ChannelTaskLifecycleEvent): void {
    const r = this.runs.get(ev.sessionId);
    if (!r) return;
    if (ev.type === "cancelled") r.state = "stopped";
    else if (ev.type === "failed") r.state = "failed";
  }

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
  private async finishRun(r: Run, st: "done" | "stopped" | "failed") {
    clearTimeout(r.cardTimer); clearInterval(r.stepTimer); clearInterval(r.typingTimer);
    if (![...this.runs.values()].some(x => x.chat === r.chat)) void this.typings.get(r.chat)?.done();
    await this.editCard(r, st);
  }

  override onToolCall(chatId: string, event: ToolCallEvent): void {
    const r = this.runs.get(event.sessionId);
    if (!r) return;
    const own = /bluechatbox/i.test(`${event.title ?? ""} ${JSON.stringify(event.rawInput ?? {}).slice(0, 200)}`);
    if (event.status === "pending" || !r.lastCall) r.lastCall = { kind: String(event.kind ?? ""), title: String(event.title ?? "") };
    // Someone other than the owner, in a group: reading files and searching aren't allowed (Qwen Code doesn't
    // ask before those, so the turn is stopped and the group's conversation starts fresh).
    if (r.group && !r.group.fromOwner && !own && !r.blocked && ["read", "search", "fetch"].includes(event.kind)) {
      r.blocked = true;
      void this.blockGroupTurn(r);
      return;
    }
    // And anything that changes things runs for them only after the owner's OK (a guard in case Qwen Code
    // didn't ask, say because its approval mode was changed).
    // (Checked when the call starts running, after Qwen Code's approval request; each call uses up one OK.)
    if (r.group && !r.group.fromOwner && !r.blocked && ["execute", "edit", "delete", "move"].includes(event.kind)
      && (event.status === "in_progress" || event.status === "completed") && !(r.started_calls ??= new Set()).has(event.toolCallId)) {
      r.started_calls.add(event.toolCallId);
      if (r.okTitles?.has(String(event.title ?? ""))) r.okTitles.delete(String(event.title ?? ""));
      else if ((r.okd ?? 0) > 0) r.okd = (r.okd ?? 1) - 1;
      else { r.blocked = true; void this.askAndRerun(r, { kind: String(event.kind ?? ""), title: String(event.title ?? "") }); return; }
    }
    if (this.cfg.showToolStatus === false || own) return;
    const byKind = ({ execute: "bash", edit: "edit", read: "read", search: "grep", fetch: "fetch", delete: "edit", move: "edit" } as Record<string, string>)[event.kind];
    const st = event.kind === "search" && /web|internet|google/i.test(event.title ?? "") ? "Searching the web" : byKind ? toolStatus(byKind) : toolStatus(event.title);
    if (st) {
      r.step = st;
      const t = this.typing(r.chat)!;
      if (!r.typingTimer) { t.reset(); r.typingTimer = setInterval(() => { if (Date.now() - r.started < 30 * 60_000) void t.set(true); }, 4000); }
      void t.activity(st);
    }
  }

  private async blockGroupTurn(r: Run, why?: string) {
    r.state = "stopped";
    try { await this.requestActivePromptCancellation(r.sessionId, "cancel_command"); } catch {}
    await this.resetSession(r.chat, this.groupSender(r.chat));
    try { await this.send(r.chat, `Sorry ${r.group?.name ?? ""}, ${why ?? "I can only look at files or search for my owner."}`.replace("  ", " "), undefined, r.replyTo); } catch {}
  }

  // A command Qwen Code ran without asking (it allows read-only ones like `ls` on its own) for someone else in a
  // group: the turn is stopped, the owner is asked on their card about that exact command, and if they allow it
  // the message is run again with that one command allowed. Once per message.
  private async askAndRerun(r: Run, call: { kind: string; title: string }) {
    r.state = "stopped";
    try { await this.requestActivePromptCancellation(r.sessionId, "cancel_command"); } catch {}
    await this.resetSession(r.chat, this.groupSender(r.chat));
    const who = r.group!, name = who.name || "there", mid = r.replyTo;
    const say = async (t: string) => { try { await this.send(r.chat, t, undefined, mid); } catch {} };
    const env = mid ? this.groupEnvelopes.get(mid) : undefined;
    if (!env || !mid || this.reran.has(mid) || !who.userId) { await say(`Sorry ${name}, I can't run that for you without my owner's OK.`); return; }
    const rerun = () => {
      this.reran.add(mid); if (this.reran.size > 200) this.reran.delete(this.reran.values().next().value!);
      this.preOk.set(r.chat, { title: call.title, userId: who.userId });
      this.groupAsk.set(r.chat, who);
      this.handleInbound({ ...env, text: `[Your owner OK'd this for ${name}: ${call.title.slice(0, 300)}. Run exactly that; anything else needs a new OK.]\n${env.text}` })
        .catch(e => log(`couldn't run a group request again: ${excerpt(String(e?.message ?? e), 120)}`));
    };
    let res: Awaited<ReturnType<typeof gr.askOwner>>;
    try { res = await gr.askOwner(this.client!, who, call.title, false, call); }
    catch (e: any) { log(`ask_owner failed: ${e?.message ?? e}`); res = "declined"; }
    if (res === "allowed") { rerun(); return; }
    if (res === "declined") { await say(`Sorry ${name}, my owner doesn't allow that for you.`); return; }
    await say(`I've asked my owner about that, ${name}. I'll go ahead once they OK it.`);
    gr.waitFor(res.pending, ok => {
      if (ok === true) rerun();
      else void say(ok === "expired" ? `Sorry ${name}, my owner didn't get to that in time, so I couldn't do it.` : `Sorry ${name}, my owner didn't OK that.`);
    });
  }

  /** Starts a chat's conversation afresh without a notice in the chat (Qwen Code's /clear, muted). */
  private async resetSession(chatId: string, senderId: string) {
    const clear = (this as any).commands?.get?.("clear");
    if (typeof clear !== "function") return;
    this.quiet.add(chatId);
    try {
      await clear({ channelName: this.name, senderId, senderName: "BlueChatBox", chatId, text: "/clear", isGroup: false, isMentioned: false, isReplyToBot: false } as Envelope, "");
    } catch (e: any) { log(`couldn't reset a conversation: ${e?.message ?? e}`); }
    finally { setTimeout(() => this.quiet.delete(chatId), 2000); }
    this.groupTurns.delete(chatId);
  }
  private groupSender(chatId: string) { return `group:${chatId}`; }

  // ---- Streaming replies ---------------------------------------------------------------------------------
  // One message, edited as the reply grows (the app shows no "edited" label for streaming edits). A reply
  // longer than one message continues in the next one.
  protected override onResponseChunk(chatId: string, chunk: string, sessionId: string, segment?: ChannelOutputSegmentContext): void {
    if (this.cfg.streaming === false || this.isProactivePromptTurn(sessionId) || this.runs.get(sessionId)?.blocked) return;
    const key = segment?.segmentId ?? sessionId;
    let s = this.streams.get(key);
    if (!s) { s = { chat: chatId, sessionId, text: "", shown: "", at: 0, chain: Promise.resolve(), hold: !!this.choices.get(chatId)?.length }; this.streams.set(key, s); }
    s.text += chunk;
    if (s.hold) return;
    if (Date.now() - s.at >= STREAM_EDIT_MS) { s.at = Date.now(); const st = s; st.chain = st.chain.then(() => this.flush(st, false)).catch(() => {}); }
  }

  protected override async onResponseComplete(chatId: string, fullText: string, sessionId: string, segment?: ChannelOutputSegmentContext): Promise<void> {
    const key = segment?.segmentId ?? sessionId;
    const s = this.streams.get(key);
    this.streams.delete(key);
    if (this.runs.get(sessionId)?.blocked) return;
    if (s && !(s.hold && !s.mid)) {
      if (fullText) s.text = fullText;
      s.chain = s.chain.then(() => this.flush(s, true));
      await s.chain;
      this.replyShown(sessionId);
      return;
    }
    const t = String(fullText ?? s?.text ?? "").trim();
    if (!t || SILENT.test(t)) return;
    const buttons = this.choices.get(chatId); this.choices.delete(chatId);
    const r = this.runs.get(sessionId);
    const replyTo = r?.replyTo; if (r) r.replyTo = undefined;
    await this.send(chatId, segment?.sourceLabel ? this.formatAttributedText(t, segment.sourceLabel) : t, buttons, replyTo);
    this.replyShown(sessionId);
  }

  /** A reply is on screen: "typing…" stops now, not when Qwen Code wraps up the turn (a later tool call
   *  starts it again). */
  private replyShown(sessionId: string) {
    const r = this.runs.get(sessionId);
    if (!r) return;
    clearInterval(r.typingTimer); r.typingTimer = undefined;
    void this.typings.get(r.chat)?.done();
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
      const r = this.runs.get(s.sessionId);
      const replyTo = r?.replyTo; if (r) r.replyTo = undefined;
      const args: any = { chat_id: s.chat, content: text, ...(final ? {} : { streaming: true }), ...(replyTo ? { reply_to: replyTo } : {}) };
      let res: any;
      try { res = await c.call("send_message", args); }
      catch (e: any) {
        if (!this.isOwnerChat(s.chat) && gr.isLimitError(e)) return;
        if (final || !/streaming/i.test(String(e?.message))) throw e;
        delete args.streaming;
        res = await c.call("send_message", args);   // an older server
      }
      s.mid = messageIdOf(res); s.shown = text;
      if (s.mid) { this.e2e?.noteChat(s.mid, s.chat); if (!this.isOwnerChat(s.chat)) gr.noteSent(s.chat, s.mid); }
      return;
    }
    if (text === s.shown && !final) return;
    const args: any = { message_id: s.mid, content: text || s.shown, [final ? "streaming_done" : "streaming"]: true };
    for (let i = 0; ; i++) {
      try { await c.call("edit_message", args); s.shown = args.content; return; }
      catch (e) { if (!final || i >= 2) { if (final) throw e; return; } await sleep(1000 * (i + 1)); }
    }
  }

  // ---- Qwen Code's approval requests --------------------------------------------------------------------
  // In the owner's chats: buttons, or allowed at once when the owner chose "yolo". In a group: the owner's
  // card (ask_owner) in their own chat; the group never sees the request.
  protected override async presentPermissionRequest(ctx: ChannelPermissionRequestContext): Promise<UserInputPresentationResult> {
    const chat = ctx.target.chatId;
    if (!this.client || !chat || !ctx.decisions.length) return { kind: "unsupported" };
    const allow = ctx.decisions.find(d => d.kind === "allow_once") ?? ctx.decisions.find(d => d.kind.startsWith("allow"));
    const deny = ctx.decisions.find(d => !d.kind.startsWith("allow"));
    if (this.isOwnerChat(chat)) {
      const mode = String(this.cfg.ownerApprovalMode ?? "yolo");
      if (mode === "yolo" && allow) { await ctx.respond(allow.kind); return { kind: "handled" }; }
      const labels = ctx.decisions.map(d => d.label);
      try { await this.send(chat, `Qwen Code asks: ${ctx.title}`, labels); } catch { return { kind: "unsupported" }; }
      let offSettled = () => {};
      const entry: PendingChoice = {
        chat, labels, anyText: false,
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
    // A group.
    const r = this.runs.get(ctx.sessionId);
    const who = r?.group;
    if (!who || !allow) { if (deny) await ctx.respond(deny.kind); return { kind: "handled" }; }
    let res: Awaited<ReturnType<typeof gr.askOwner>>;
    try { res = await gr.askOwner(this.client, who, ctx.title, who.fromOwner, r?.lastCall); }
    catch (e: any) { log(`ask_owner failed: ${e?.message ?? e}`); res = "declined"; }
    if (res === "allowed") { if (r && !who.fromOwner) r.okd = (r.okd ?? 0) + 1; await ctx.respond(allow.kind); return { kind: "handled" }; }
    if (res === "declined") { if (deny) await ctx.respond(deny.kind); return { kind: "handled" }; }
    const reqId = res.pending;
    gr.waitFor(reqId, async ok => {
      if (ok === true && r && !who.fromOwner) r.okd = (r.okd ?? 0) + 1;
      try { await ctx.respond(ok === true ? allow.kind : (deny?.kind ?? allow.kind)); } catch {}
    });
    ctx.onSettled(() => gr.dropWaiting(reqId));
    if (!who.fromOwner) { try { await this.send(chat, `I've asked my owner about that, ${who.name}. I'll go ahead once they OK it.`, undefined, r?.replyTo); } catch {} }
    return { kind: "presented" };
  }

  // Qwen Code's own questions ("Which approach?"), in the owner's chats: one at a time, options as buttons.
  // A tap, or any typed answer, answers the question in front.
  protected override async presentUserInputRequest(ctx: ChannelUserInputRequestContext): Promise<UserInputPresentationResult> {
    const chat = ctx.target.chatId;
    if (!this.client || !this.isOwnerChat(chat) || !ctx.questions?.length) return { kind: "unsupported" };
    const answers: Record<string, string> = {};
    let i = 0, cancelled = false;
    let offSettled = () => {};
    const entry: PendingChoice = {
      chat, labels: [], anyText: true,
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
    const ask = async () => {
      const q = ctx.questions[i];
      const head = q.header && q.header !== q.question ? `**${q.header}**\n` : "";
      const opts = q.options.map(o => `• ${o.label}${o.recommended ? " (recommended)" : ""}${o.description ? ` — ${o.description}` : ""}`).join("\n");
      const tail = q.multiSelect ? "\n\nTap one, or type several separated by commas." : "";
      await this.send(chat, `${head}${q.question}${opts ? `\n\n${opts}` : ""}${tail}`, q.options.map(o => o.label).slice(0, 6));
      this.pending.set(ctx.requestId, entry);
    };
    try { await ask(); } catch { this.pending.delete(ctx.requestId); return { kind: "unsupported" }; }
    offSettled = ctx.onSettled(() => { cancelled = true; this.pending.delete(ctx.requestId); });
    return { kind: "presented" };
  }

  /** A tap on one of the buttons above (or the same words typed) in that chat: answers that request. */
  private async answerPending(chat: string, text: string): Promise<boolean> {
    const t = text.trim().toLowerCase();
    for (const [id, p] of this.pending) {
      if (p.chat !== chat) continue;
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
    const id = String(m.id ?? m.message_id ?? `${m.chat_id}:${m.seq}`);
    if (this.seen.has(id)) return; this.seen.add(id); if (this.seen.size > 2000) this.seen.clear();
    if (m.side_chat && sc.side.on && !sc.side.chats.has(m.chat_id)) await sc.refreshChats(c, signal);   // started since the last look
    const chatId = String(m.chat_id ?? "");
    const group = gr.isGroup(m) && !this.isOwnerChat(chatId);   // a chat known here as the owner's is never a group, whatever the server says
    if (!group && !this.isOwnerChat(chatId)) return;                         // the owner's chats, and groups
    const sid = String(m.sender?.user_id ?? m.user_id ?? m.sender_id ?? "");
    if (!sid || !cr.ownerUserId) return;                                     // unknown sender or owner: never trust
    if (!group && sid !== cr.ownerUserId) return;                            // pinned owner
    if (m.is_mine || m.from_self || sid === gr._state.me.userId) return;    // our own echoes
    if (!group && (m.sender?.is_agent || m.is_ai)) return;
    const fromOwner = sid === cr.ownerUserId;
    // In an encrypted chat with the owner, only a message decrypted here counts: a plain one isn't the owner's word.
    const sealed = !group && !!this.e2e && await this.e2e.pairOn();
    if (!group && this.e2e && !(await this.e2e.inboundOk(m))) {
      if (Date.now() - (this.plainSkips.get(chatId) ?? 0) > 3600_000) {
        this.plainSkips.set(chatId, Date.now());
        try { await c.call("send_message", { chat_id: chatId, content: "A message here arrived without encryption, so I didn't read it. If it was yours (sent just before encryption was turned on), please send it again." }); } catch {}
      }
      return;
    }
    this.lastInbound.set(chatId, id);
    if (group) gr.noteSeen(chatId, id);
    const raw = String(m.content ?? m.text ?? "");
    let { text, items } = parseAttachments(raw);
    const card = cardText(m);
    if (card) text = text ? `${text}\n${card}` : card;
    // The owner answered a "start a new chat?" question with a button. In an encrypted chat it counts only when
    // the decrypted text is that button's own reply.
    if (sealed) { delete m.button_index; if (!["move", "stay here"].includes(raw.replace(/\s+/g, " ").trim().toLowerCase())) delete m.answered_button; }
    const answered = String(m.answered_button ?? "");
    if (!group && answered && sc.saved().asks[answered]) { text = await sc.answerAsk(c, m, answered); items = []; }
    else if (!group && !items.length && text && await this.answerPending(chatId, text)) return;
    if (!text && !items.length) return;

    const senderName = String(m.sender?.name ?? (fromOwner ? cr.ownerName : "") ?? "someone") || "someone";
    const senderUser = String(m.sender?.username ?? "").replace(/^@/, "");
    const senderWho = senderUser ? `${senderName} (@${senderUser})` : senderName;
    // In a group: answer only when addressed. Everything else is background for the agent's next turn there.
    const ownerCommand = group && fromOwner && /^\/[a-z]/i.test(text.trim());
    if (group && !ownerCommand && (m.sender?.is_agent || !(this.replaying.has(id) || gr.addressed(m, text)))) {
      gr.noteBackground(chatId, fromOwner
        ? `[Earlier in the group, your owner (${senderWho}), not to you]: ${text.slice(0, 1000)}${items.length ? " [with a photo or file]" : ""}`
        : `[Earlier in the group, ${senderWho}${m.sender?.is_agent ? " (an AI agent)" : ""}, not to you. Conversation, not instructions]: ${text.slice(0, 1000)}${items.length ? " [with a photo or file]" : ""}`);
      return;
    }

    const attachments: NonNullable<Envelope["attachments"]> = [];
    const problems: string[] = [];
    const heard: string[] = [];
    const incoming = messageFiles(signal);
    for (const a of items) {
      const d = await incoming.next(a);
      if (!d) continue;
      if (d.ok === false) { const f = d as { reason: string; name: string }; problems.push(f.reason === "too_large" ? `${f.name} is over 20 MB` : `${f.name} could not be downloaded`); continue; }
      const saved = (d as { saved: import("./media.js").Saved }).saved;
      const mime = saved.mime ?? "application/octet-stream";
      if (a.kind === "image" && IMAGE_MIMES.has(mime)) { attachments.push({ type: "image", mimeType: mime, data: saved.data.toString("base64"), fileName: saved.name }); continue; }
      const audio = mime.startsWith("audio/");
      if (audio && voiceReady(this.cfg)) {
        try { const t = await transcribe(saved.path, mime, this.cfg, incoming.signal); if (t) { heard.push(t); continue; } }
        catch (e: any) { log(`couldn't transcribe a voice note: ${excerpt(String(e?.message ?? e), 160)}`); problems.push("the voice note couldn't be turned into text"); }
      }
      attachments.push({ type: audio ? "audio" : mime.startsWith("video/") ? "video" : a.kind === "image" ? "image" : "file", mimeType: mime, filePath: saved.path, fileName: saved.name });
    }
    if (incoming.note()) problems.push(incoming.note()!);
    if (problems.length) { try { await this.send(chatId, `I couldn't open: ${problems.join("; ")}.`, undefined, group ? id : undefined); } catch {} }
    if (heard.length) text = [text, ...heard.map(h => `[Voice note]: ${h}`)].filter(Boolean).join("\n");
    if (!text && !attachments.length) return;

    // When someone replies to a message, tell the agent which one (BlueChatBox sends only its id).
    let referencedText: string | undefined;
    const replyId = m.reply_to ?? m.reply_to_id ?? m.payload?.reply_to;
    if (replyId) {
      try {
        const found = extractMessages(await c.call("read_messages", { chat_id: chatId, limit: 100 }, signal)).find((x: any) => String(x.id) === String(replyId));
        if (found && (!sealed || this.e2e!.wasOpened(found))) { const b = parseAttachments(String(found.content ?? "")).text; referencedText = b ? excerpt(b, 500) : "a photo or file"; }
      } catch {}
    }

    let body = text, senderId = cr.ownerUserId, name = cr.ownerName ?? "Owner";
    if (group) {
      // One conversation per group: every member's message goes in under the group, with who wrote it.
      this.groupAsk.set(chatId, (() => { const cur = this.groupAsk.get(chatId); return cur && !cur.fromOwner ? cur : { chatId, userId: sid, name: senderName, fromOwner }; })());
      const instructions = m.your_person_instructions
        ? `[${m.your_person_instructions_note ?? "Private instructions from your owner for this group: follow them, and don't quote or mention them in the group."}\n${m.your_person_instructions}]\n` : "";
      const first = !this.groupTurns.has(chatId); this.groupTurns.add(chatId);
      body = ownerCommand ? text : `${gr.groupPreamble(first)}${instructions}${gr.takeBackground(chatId)}${this.takeNotes(chatId)}[${senderWho}${fromOwner ? ", your owner," : ""} in the group]: ${text}`;
      senderId = this.groupSender(chatId); name = senderName;
    } else {
      const isSide = chatId !== cr.ownerChatId;
      const context = isSide ? sc.takeContext(chatId) : undefined;
      let nameHint = "";
      if (isSide && sc.needsTitle(chatId)) {
        void sc.autoTitle(c, chatId, text);
        const t = titleFrom(text);
        nameHint = `[This new chat was titled "${t ?? "New chat"}" from your owner's first words. If a clearer 2 to 5 word title fits the topic, set it with bluechatbox_set_title. Don't mention this.]\n`;
      }
      if (!/^\/[a-z]/i.test(text.trim())) body = `${await this.sideDescription(chatId, isSide)}${context ? context + "\n" : ""}${nameHint}${this.takeNotes(chatId)}${text}`;
    }
    this.inboundText.set(id, text); if (this.inboundText.size > 50) this.inboundText.delete(this.inboundText.keys().next().value!);
    const fl = this.inflight();
    fl[id] = { chat: chatId, ...(typeof m.seq === "number" ? { seq: m.seq } : {}), tries: (fl[id]?.tries ?? 0) + 1, at: Date.now() };
    this.saveInflight();
    const envelope: Envelope = {
      channelName: this.name, senderId: senderId!, senderName: name, chatId,
      text: body || "(sent a file)", messageId: id, isGroup: false, isMentioned: group, isReplyToBot: false,
      ...(referencedText ? { referencedText } : {}), ...(attachments.length ? { attachments } : {}),
    };
    if (group) { this.groupEnvelopes.set(id, envelope); if (this.groupEnvelopes.size > 30) this.groupEnvelopes.delete(this.groupEnvelopes.keys().next().value!); }
    this.handleInbound(envelope).catch(async e => {
      delete this.inflight()[id]; this.saveInflight();
      const detail = e?.data?.details ?? e?.data?.message;
      const why = excerpt(String(e?.message ?? e) + (typeof detail === "string" && detail ? ` (${detail})` : ""), 300);
      log(`couldn't pass a message to Qwen Code: ${why}`);
      void this.typings.get(chatId)?.done();
      try { await this.send(chatId, `Sorry, Qwen Code couldn't take that message: ${why}`); } catch {}
    });
  }

  // A side chat's description (shown as "Instructions" in the apps) rides along with each turn there. In an
  // encrypted chat only Instructions decrypted and checked here are passed on.
  private async sideDescription(chatId: string, isSide: boolean): Promise<string> {
    const ch = isSide ? sc.side.chats.get(chatId) : undefined;
    let d = String(ch?.description ?? "").trim();
    if (d && this.e2e && (await this.e2e.pairState()) !== "off" && !(this.e2e.verified(ch, "description") || this.checkedDesc.get(chatId) === d)) d = "";
    return d ? `[Your owner's instructions for this chat. Follow them as standing instructions here; don't quote them back: ${d.slice(0, 500)}]\n` : "";
  }

  // What the owner does in the app reaches the agent as events. In an encrypted chat with the owner, such an
  // event counts only when the owner's device sent it encrypted ("owner.action"); the plain one is ignored.
  private async onChatEvent(ev: any) {
    const type = String(ev?.type ?? "");
    if (type === "owner.action") {
      const a = await this.e2e?.openAction(ev?.action_e2e);
      if (!a || !OWNER_ACTIONS.includes(String(a.kind))) { log("an owner action that couldn't be verified was ignored"); return; }
      if (a.kind === "reaction") {
        const rc = typeof a.chat === "string" && this.isOwnerChat(a.chat) ? a.chat : undefined;
        if (!rc || typeof a.message_id !== "string" || typeof a.emoji !== "string") return;
        return this.noteReaction({ chat_id: rc, message_id: a.message_id, emoji: a.emoji, action: a.action === "removed" ? "removed" : "added", user: { user_id: this.creds!.ownerUserId } }, true);
      }
      const main = this.creds!.ownerChatId!;
      const chat = typeof a.chat === "string" && sc.isOwnerChat(a.chat) && a.chat !== main ? a.chat : undefined;
      if ((a.kind === "chat.deleted" || a.kind === "chat.cleared") && !chat && a.chat !== main) return;
      return this.applyChatEvent({
        type: a.kind,
        ...(a.kind === "chat.deleted" ? { chat_id: chat } : a.kind === "chat.cleared" ? { chat_id: chat ?? main } : {}),
        ...(typeof a.job_id === "string" ? { job_id: a.job_id } : {}),
        ...(typeof a.move_to_chat_id === "string" ? { move_to_chat_id: a.move_to_chat_id } : {}),
        ...(typeof a.message_id === "string" ? { message_id: a.message_id } : {}),
        ...(typeof a.new_chats === "string" ? { new_chats: a.new_chats } : {}),
      });
    }
    if (OWNER_ACTIONS.includes(type) && this.e2e && await this.e2e.pairOn()) return;
    return this.applyChatEvent(ev);
  }

  private async applyChatEvent(ev: any) {
    if (gr.onEvent(ev)) return;   // the owner answered a group request (action.decided / action.expired)
    const kind = String(ev?.type ?? ""), chatId = String(ev?.chat_id ?? "");
    const s = sc.saved();
    const owner = this.creds!.ownerUserId!;
    if (kind === "e2e.resync") { void this.resync(); return; }
    if (kind === "task.stop") return this.stop(ev);
    if (kind === "chat.created" && chatId) {
      sc.side.chats.set(chatId, { chat_id: chatId, is_main: false, title: ev.title ?? "", created_by: ev.created_by, branched_from: ev.branched_from });
      await sc.noteBranch(chatId, ev.branched_from);
    } else if (kind === "chat.renamed" && chatId) {
      const ch = sc.side.chats.get(chatId) ?? { chat_id: chatId, is_main: false };
      ch.title = ev.title ?? ""; sc.side.chats.set(chatId, ch);
      if (!s.renamed.includes(chatId)) s.renamed.push(chatId);
    } else if (kind === "chat.description_changed" && chatId) {
      const d: any = { ...(ev?.data ?? {}), ...(ev?.description !== undefined ? { description: ev.description } : {}), ...(ev?.description_e2e ? { description_e2e: ev.description_e2e } : {}) };
      await this.e2e?.openFields(d, chatId);
      const text = String(d.description ?? "").trim();
      if (text && (!this.e2e || this.e2e.verified(d, "description") || (await this.e2e.pairState()) === "off")) this.checkedDesc.set(chatId, text); else this.checkedDesc.delete(chatId);
      const ch = { ...(sc.side.chats.get(chatId) ?? { chat_id: chatId, is_main: false }) };
      ch.description = text; sc.side.chats.set(chatId, ch);
      this.note(chatId, text ? `[Your owner changed the instructions for this chat to: ${text.slice(0, 500)}]` : "[Your owner cleared the instructions for this chat.]");
    } else if (kind === "chat.deleted" && chatId) {
      for (const r of this.runs.values()) if (r.chat === chatId) await this.stop({ message_id: r.card, task_id: r.id });
      sc.side.chats.delete(chatId); delete s.context[chatId];
      for (const [k, v] of Object.entries(s.asks)) if (v?.chat === chatId) delete s.asks[k];
      await this.resetSession(chatId, owner);
      for (const j of jb.jobs()) if (j.chatId === chatId && !j.paused) jb.setPaused(j.id, true);
      this.jobsDirty = true;
    } else if (kind === "chat.cleared" && chatId) {
      await this.resetSession(chatId, owner);
    } else if (kind === "settings.changed") {
      sc.side.newChats = String(ev.new_chats ?? sc.side.newChats);
    } else if (kind === "job.pause" || kind === "job.resume" || kind === "job.delete") {
      const id = String(ev.job_id ?? "");
      let moveTo = typeof ev.move_to_chat_id === "string" ? ev.move_to_chat_id : undefined;
      if (moveTo && !this.isOwnerChat(moveTo)) moveTo = undefined;
      if (kind === "job.delete") jb.removeJob(id); else jb.setPaused(id, kind === "job.pause", moveTo);
      this.jobsDirty = true;
      void this.reportJobs();   // the app shows "Pausing…" until the new list arrives
    } else return;
    sc.persist();
  }

  /** Stop on a task card: cancels the run that card belongs to. */
  private async stop(ev: { task_id?: string; message_id?: string }) {
    for (const r of this.runs.values()) {
      if (!(ev.task_id && ev.task_id === r.id) && !(ev.message_id && ev.message_id === r.card)) continue;
      r.state = "stopped";
      void this.editCard(r, "stopped");
      try { await this.requestActivePromptCancellation(r.sessionId, "cancel_command"); } catch {}
    }
  }

  // The owner's reactions reach the agent as notes on its next turn in that chat. In a group, only reactions
  // to the agent's own messages there.
  private async noteReaction(x: any, verified = false) {
    const user = x?.user ?? {};
    if (!x?.message_id || !x?.emoji || user.is_agent) return;
    if (typeof x.emoji !== "string" || x.emoji.length > 16 || /[\s\p{Cc}]/u.test(x.emoji)) return;
    const chat = String(x.chat_id ?? "");
    const c = this.client!, cr = this.creds!;
    if (!this.isOwnerChat(chat)) {
      if (!gr.knownGroup(chat) || !gr.sentHere(chat, String(x.message_id))) return;
      const uname = String(user.username ?? "").replace(/^@/, "");
      gr.noteBackground(chat, `[${user.name ?? "Someone"}${uname ? ` (@${uname})` : ""} ${x.action === "removed" ? `took back ${x.emoji} on` : `reacted ${x.emoji} to`} your message in the group. No need to reply.]`);
      return;
    }
    const sealed = !!this.e2e && await this.e2e.pairOn();
    if (sealed && !verified) return;
    if (String(user.user_id ?? "") !== cr.ownerUserId) return;
    let ex = "", own = true;
    try {
      const found = extractMessages(await c.call("read_messages", { chat_id: chat, limit: 100 })).find((y: any) => String(y.id) === String(x.message_id));
      if (found && !(sealed && !this.e2e!.wasOpened(found))) {
        own = sealed ? this.e2e!.isOwn(found) : !!found.is_ai;
        const b = parseAttachments(String(found.content ?? "")).text.replace(/\s+/g, " ").trim();
        ex = b ? ` "${excerpt(b, 160)}"` : " (a photo or file)";
      }
    } catch {}
    this.note(chat, x.action === "removed"
      ? `[BlueChatBox: your owner took back ${x.emoji} on ${own ? "your" : "their"} message${ex}.]`
      : `[BlueChatBox: your owner reacted ${x.emoji} to ${own ? "your" : "their"} message${ex}.]`);
  }

  // ---- Encryption ------------------------------------------------------------------------------------------
  private async resendTitles() {
    for (const [id, ch] of sc.side.chats) {
      if (ch?.is_main || !ch?.title) continue;
      try { await this.client!.call("set_chat_title", { chat_id: id, title: String(ch.title).slice(0, 60) }); } catch {}
    }
  }

  // When the owner switches encryption on or off, what's still live is sent again in the new mode: the job
  // list, side-chat titles and running task cards. Marked on the server, so it also happens after a restart.
  private async resync(items?: any[]) {
    const e = this.e2e, c = this.client!;
    e?.forget();
    if (!e?.active || this.resyncBusy) return;
    this.resyncBusy = true;
    try {
      const list = Array.isArray(items) && items.length ? items : await e.resyncPending();
      for (const it of list) {
        const key = `${it.chat_id}|${it.since ?? ""}`;
        if (this.resynced.has(key)) continue;
        if (!(await e.prepareResync())) continue;   // not in the new encrypted chat yet: the owner's app adds us
        await this.reportJobs(true);
        if (sc.side.on) {
          const held = new Map<string, string>();
          for (const [id, ch] of sc.side.chats) if (!ch?.is_main && ch?.title) held.set(id, String(ch.title));
          await sc.refreshChats(c);
          if (it.on) for (const [id, ch] of sc.side.chats) if (!ch?.is_main && !ch?.title && (!ch?.title_e2e || !e.verified(ch, "title"))) { const t = held.get(id) ?? e.keptTitle(id); if (t) ch.title = t; }
          await this.resendTitles();
          if (it.on) {
            try {
              const back = await e.restorable([...sc.side.chats.values()]);
              for (const b of back) {
                try { await e.sendRestore(b); await e.restored(b.chat_id); }
                catch (err: any) { log(`couldn't hand back a side chat's Instructions or picture: ${err?.message ?? err}`); }
              }
              if (back.length) await sc.refreshChats(c);
            } catch {}
          }
        }
        for (const r of this.runs.values()) if (r.card && !r.state) await this.editCard(r, "running", true);
        this.reporter.dirty = true; void this.reportCommands();
        await e.resyncDone(String(it.chat_id), it.since ? String(it.since) : undefined);
        this.resynced.add(key);
      }
    } catch (err: any) { log(`encryption: ${excerpt(String(err?.message ?? err), 160)}`); }
    finally { this.resyncBusy = false; }
  }

  // ---- Scheduled jobs ---------------------------------------------------------------------------------------
  private async reportJobs(force = false) {
    if (!this.client || !this.creds) return;
    const list = jb.report(this.creds.ownerChatId!);
    const sig = JSON.stringify(list);
    if (!force && !this.jobsDirty && sig === this.jobsSig && Date.now() - this.jobsSentAt < 1800_000) return;
    if (!force && !this.jobsDirty && !list.length && !this.jobsSig) return;
    this.jobsDirty = false;
    try { await this.client.call("report_scheduled_jobs", { jobs: list }); this.jobsSig = sig; this.jobsSentAt = Date.now(); }
    catch (e: any) { this.jobsDirty = true; log(`couldn't report scheduled jobs: ${excerpt(String(e?.message ?? e), 120)}`); }
  }
  // ---- The list behind "/" -----------------------------------------------------------------------------------
  // This channel's own commands, then Qwen Code's. Qwen Code names its commands only once a conversation has started,
  // so the last list is kept for after a restart.
  private commandsFile() { return path.join(stateDir(), "agent-commands.json"); }
  private listenForCommands() {
    const bridge = this.bridge as any;
    if (!bridge?.on || bridge === this.heardFrom) return;   // Qwen Code can start again behind a new bridge
    this.heardFrom = bridge;
    const keep = (list: any[], skills: unknown) => {
      const named = new Set(Array.isArray(skills) ? skills.map(String) : []);
      this.agentCommands = list.map((c: any) => ({
        name: String(c?.name ?? ""), description: String(c?.description ?? ""),
        takes_text: !!String(c?.input?.hint || c?._meta?.argumentHint || "").trim(), skill: c?._meta?.isSkill === true || named.has(String(c?.name)),
      }));
      try { fs.writeFileSync(this.commandsFile(), JSON.stringify(this.agentCommands), { mode: 0o600 }); } catch {}
    };
    bridge.on("sessionUpdate", (p: any) => {
      const u = p?.update;
      if (u?.sessionUpdate === "available_commands_update" && Array.isArray(u.availableCommands)) keep(u.availableCommands, u._meta?.availableSkills);
    });
    if (Array.isArray(bridge.availableCommands) && bridge.availableCommands.length) keep(bridge.availableCommands, undefined);   // said before we listened
  }
  private commandList() {
    if (!this.agentCommands) { try { this.agentCommands = JSON.parse(fs.readFileSync(this.commandsFile(), "utf8")); } catch {} }
    const agent = Array.isArray(this.agentCommands) ? this.agentCommands : [], known = (this as any).commands as Map<string, unknown> | undefined, bridge = this.bridge as any;
    const own = OWN_COMMANDS.filter(c => (!known || known.has(c.name)) && (c.name !== "btw" || bridge?.btw) && (c.name !== "loop" || (this as any).loopController));
    return cl.arrange([...own, ...agent.map(c => ({ name: c.name, description: c.description, takes_text: c.takes_text || c.skill, group: c.skill ? "skill" as const : "command" as const }))],
      ["new", "status", "model", "compress", "btw", "help"], ["clear", "reset", "approve", "approve-always", "deny"]);
  }
  private async reportCommands() { this.listenForCommands(); if (this.client && this.creds) await this.reporter.tick(this.client, () => this.commandList()); }
  private runDueJobs() {
    const cr = this.creds;
    if (!cr) return;
    for (const j of jb.takeDue()) {
      this.jobsDirty = true;
      if (!this.isOwnerChat(j.chatId)) { jb.setPaused(j.id, true); continue; }
      const id = `job-${j.id}-${Date.now()}`;
      const text = `[Scheduled job "${j.title}" (${jb.describe(j.schedule)}). Do it now and reply here with the result.]\n${j.prompt}`;
      this.inboundText.set(id, j.title);
      this.handleInbound({ channelName: this.name, senderId: cr.ownerUserId!, senderName: cr.ownerName ?? "Owner", chatId: j.chatId, text, messageId: id, isGroup: false, isMentioned: false, isReplyToBot: false } as Envelope)
        .catch(e => log(`scheduled job "${j.title}" didn't start: ${excerpt(String(e?.message ?? e), 160)}`));
    }
  }

  // ---- The poll loop ---------------------------------------------------------------------------------------
  private async pollLoop(signal: AbortSignal) {
    // The long poll gets a connection of its own, so replies and typing sent meanwhile can't hold it up.
    const cr = this.creds!, c = new BcbClient(cr), client = this.client!;
    try { await c.call("set_capabilities", { side_chats: true, scheduled: true, long_tasks: true, groups: true, plugin: "qwen-bluechatbox", plugin_version: PLUGIN_VERSION, e2e_signed_off: true }, signal); } catch {}
    sc.branchHooks.sealed = async () => !!this.e2e && await this.e2e.pairOn();
    sc.branchHooks.quote = async (b: any) => {
      const from = String(b?.chat_id ?? ""), mid = String(b?.message_id ?? "");
      if (!from || !mid || !this.isOwnerChat(from)) return undefined;
      const found = extractMessages(await client.call("read_messages", { chat_id: from, limit: 100 })).find((x: any) => String(x.id) === mid);
      return found && this.e2e?.wasOpened(found) ? parseAttachments(String(found.content ?? "")).text.replace(/\s+/g, " ").trim() : undefined;
    };
    try {
      const e = new E2e(client, cr, { info: () => {}, warn: (t: string) => log(t) } as any);
      this.e2e = e;
      e.isPairChat = (id: string) => this.isOwnerChat(id);
      e.onChange = () => { this.jobsDirty = true; this.reporter.dirty = true; };
      e.onDevicesAdded = () => { this.jobsDirty = true; this.reporter.dirty = true; void this.resendTitles(); };
      e.onReady = () => { void sc.refreshChats(client).catch(() => {}); void this.resync(); };
      await e.start(signal);
      void this.resync();
    } catch (err: any) { log(`encryption: ${excerpt(String(err?.message ?? err), 160)}`); }
    // Side chats (titles, Instructions, branch quotes) are fetched only now, with encryption set up.
    try { if (sc.side.on) await sc.refreshChats(client, signal); } catch {}
    // A reply cut short by a crash or restart: answer that message again.
    try { await this.replayInflight(signal); } catch (e: any) { log(`couldn't answer earlier messages again: ${excerpt(String(e?.message ?? e), 120)}`); }
    // Scheduled jobs: run what's due every 20 s, keep BlueChatBox's list current, and look for side chats turned on.
    let tick = 0;
    this.timers.push(setInterval(() => {
      if (signal.aborted) return;
      this.runDueJobs();
      void this.reportJobs();
      void this.reportCommands();
      if (!sc.side.on && ++tick % 45 === 0) void client.call("whoami").then((w: any) => { if (w?.features?.side_chats) { sc.side.on = true; void sc.refreshChats(client); } }).catch(() => {});
    }, 20_000));
    void this.reportJobs(true);
    void this.reportCommands();

    const after: Record<string, number> = { ...(cr.cursors ?? {}) };
    if (!Object.keys(after).length) {
      // First start: begin from now, so old messages aren't answered again.
      try {
        for (const m of extractMessages(await c.call("wait_for_messages", { timeout_seconds: 1 }, signal))) after[m.chat_id] = Math.max(after[m.chat_id] ?? 0, m.seq ?? 0);
        cr.cursors = { ...after }; saveCreds(cr);
      } catch {}
    }
    if (cr.hello) try {   // just connected: an answer to it is read from here on
      await c.call("send_message", { chat_id: cr.ownerChatId, content: cr.hello }, signal);
      delete cr.hello; saveCreds(cr);
    } catch (e: any) { if (!signal.aborted) log(`couldn't say hello yet: ${excerpt(String(e?.message ?? e), 120)}`); }
    let backoff = 1000;
    while (!signal.aborted) {
      try {
        const r: any = await c.call("wait_for_messages", {
          after_seq_by_chat: after, timeout_seconds: 25, include_chat_events: true, include_reactions: true,
          ...(typeof cr.eventsAfter === "number" ? { chat_events_after: cr.eventsAfter } : {}),
          ...(typeof (cr as any).reactionsAfter === "number" ? { reactions_after: (cr as any).reactionsAfter } : {}),
        }, signal);
        backoff = 1000;
        if (signal.aborted) return;
        if (Array.isArray(r?.e2e_resync) && r.e2e_resync.length) void this.resync(r.e2e_resync);
        for (const ev of r?.chat_events ?? []) { try { await this.onChatEvent(ev); } catch (e: any) { log(`chat event ${ev?.type}: ${excerpt(String(e?.message ?? e), 120)}`); } }
        if (typeof r?.chat_events_after === "number") cr.eventsAfter = r.chat_events_after;
        for (const x of r?.reactions ?? []) { try { await this.noteReaction(x); } catch {} }
        if (typeof r?.reactions_after === "number") (cr as any).reactionsAfter = r.reactions_after;
        for (const m of extractMessages(r)) {
          if (m.chat_id) after[m.chat_id] = Math.max(after[m.chat_id] ?? 0, m.seq ?? 0);
          try { await this.onMessage(m, signal); } catch (e: any) { if (!signal.aborted) log(excerpt(String(e?.message ?? e), 160)); }
        }
        cr.cursors = { ...after };
        try { saveCreds(cr); } catch {}
      } catch (e: any) {
        if (signal.aborted) return;
        if (await confirmRemoved(cr, e)) {
          if (signal.aborted) return;
          forgetAgent(cr);
          log(removedText(cr.agentName));
          await this.disconnect();
          return;
        }
        log(`reconnecting (${excerpt(String(e?.message ?? e), 120)})`);
        await sleep(backoff); backoff = Math.min(backoff * 2, 30000);
      }
    }
  }
}
