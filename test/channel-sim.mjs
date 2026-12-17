// Simulation of the channel's own logic against a fake BlueChatBox and a stub Qwen Code bridge:
// owner-only receiving, streaming edits, permission buttons, silent replies, long replies, /cancel wiring.
// Run: npm test (after npm run build).
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bcb-qwen-sim-"));
process.env.QWEN_HOME = tmp;
const { BlueChatBoxChannel, plugin } = await import("../dist/index.js");

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) { pass++; } else { fail++; console.log("FAIL:", name); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const noop = () => {};
const bridge = new Proxy({}, { get: (_t, k) => k === "then" ? undefined : (k === "on" || k === "off" || k === "removeListener") ? noop : () => Promise.resolve(undefined) });

ok(plugin.channelType === "bluechatbox" && plugin.displayName === "BlueChatBox", "plugin ids");
const ch = plugin.createChannel("bluechatbox", { type: "bluechatbox", token: "", allowedUsers: [], sessionScope: "user", cwd: tmp, stateDir: path.join(tmp, "state") }, bridge);
ok(ch instanceof BlueChatBoxChannel, "createChannel builds the channel");
ok(ch.config?.privatePolicy === "open" || ch.cfg?.privatePolicy === "open", "base allowlist opened (owner filter is the plugin's)");
ok(typeof ch.cfg.instructions === "string" && ch.cfg.instructions.includes("BlueChatBox"), "default instructions");

// A fake BlueChatBox client.
const calls = [];
let nextId = 1;
ch.client = { call: async (tool, args) => { calls.push({ tool, args }); return tool === "send_message" ? { message: { id: `m${nextId++}` } } : {}; } };
ch.creds = { ownerChatId: "chat-1", ownerUserId: "owner-1", ownerName: "Ann", agentName: "Qwen Code" };
const inbound = [];
ch.handleInbound = async env => { inbound.push(env); };

// Receiving: only the owner, in the owner's chat, never our own echoes, never twice.
const sig = new AbortController().signal;
await ch.onMessage({ id: "a", chat_id: "chat-1", user_id: "owner-1", content: "hello" }, sig);
await ch.onMessage({ id: "a", chat_id: "chat-1", user_id: "owner-1", content: "hello" }, sig);
await ch.onMessage({ id: "b", chat_id: "chat-1", user_id: "stranger", content: "hi" }, sig);
await ch.onMessage({ id: "c", chat_id: "other", user_id: "owner-1", content: "hi" }, sig);
await ch.onMessage({ id: "d", chat_id: "chat-1", user_id: "owner-1", is_ai: true, content: "echo" }, sig);
await ch.onMessage({ id: "e", chat_id: "chat-1", user_id: "owner-1", content: "" }, sig);
ok(inbound.length === 1, "only one owner message passed on");
const env = inbound[0];
ok(env?.text === "hello" && env.senderId === "owner-1" && env.chatId === "chat-1" && env.isGroup === false, "envelope fields");

// An unknown owner (no pinned user id) is never trusted.
const saved = ch.creds.ownerUserId; ch.creds.ownerUserId = undefined;
await ch.onMessage({ id: "f", chat_id: "chat-1", user_id: "owner-1", content: "x" }, sig);
ok(inbound.length === 1, "no pinned owner: nothing passed on");
ch.creds.ownerUserId = saved;

// Attachment links outside BlueChatBox's storage are not downloaded.
calls.length = 0;
await ch.onMessage({ id: "g", chat_id: "chat-1", user_id: "owner-1", content: "look ![image](https://evil.example.com/x.png)" }, sig);
ok(inbound.at(-1)?.text === "look" && !inbound.at(-1)?.attachments, "foreign image link not fetched");
ok(calls.some(c => c.tool === "send_message" && /couldn't open/.test(c.args.content)), "owner told the file couldn't be opened");

// Streaming: first frame marked streaming, edits, then streaming_done with the full text.
calls.length = 0;
const seg = { segmentId: "s1", sessionId: "sess", runId: "r1" };
ch.onResponseChunk("chat-1", "**", "sess", seg);
await sleep(20);
ok(!calls.length, "markup-only start waits");
ch.streams.get("s1").at = 0;
ch.onResponseChunk("chat-1", "Hello there", "sess", seg);
await sleep(50);
ok(calls[0]?.tool === "send_message" && calls[0].args.streaming === true, "first frame is a streaming message");
ch.streams.get("s1").at = 0;
ch.onResponseChunk("chat-1", ", more text", "sess", seg);
await sleep(50);
ok(calls[1]?.tool === "edit_message" && calls[1].args.streaming === true && calls[1].args.content.includes("more text"), "streaming edit");
await ch.onResponseComplete("chat-1", "**Hello there**, more text. Done.", "sess", seg);
const last = calls.at(-1);
ok(last.tool === "edit_message" && last.args.streaming_done === true && last.args.content.endsWith("Done."), "final edit marks streaming_done");
ok(!ch.streams.size, "stream closed");

// A reply that never streamed goes out whole.
calls.length = 0;
await ch.onResponseComplete("chat-1", "- one\n- two", "sess2", { segmentId: "s2" });
ok(calls.length === 1 && calls[0].args.content === "• one\n• two" && calls[0].args.streaming === undefined, "plain send with app bullets");

// Silent replies send nothing.
calls.length = 0;
ch.onResponseChunk("chat-1", "[SIL", "sess3", { segmentId: "s3" });
await sleep(20);
await ch.onResponseComplete("chat-1", "[SILENT]", "sess3", { segmentId: "s3" });
await ch.sendMessage("chat-1", "NO_REPLY");
ok(calls.length === 0, "silent replies stay silent");

// Long replies are split.
calls.length = 0;
await ch.onResponseComplete("chat-1", ("word ".repeat(900) + "\n\n").repeat(2), "sess4", { segmentId: "s4" });
ok(calls.length === 3 && calls.every(c => c.args.content.length <= 3900), "long reply split into messages under the limit");

// Permission request: buttons, then a tap answers it and isn't passed on as a message.
calls.length = 0;
let answered, settled;
const res = await ch.presentPermissionRequest({
  requestId: "p1", sessionId: "sess", runId: "r1", owner: {}, target: { chatId: "chat-1" }, title: "Run `ls`",
  decisions: [{ kind: "allow_once", label: "Allow" }, { kind: "reject_once", label: "Reject" }],
  onSettled: l => { settled = l; return () => { settled = undefined; }; }, respond: async k => { answered = k; return true; },
});
ok(res.kind === "presented", "permission presented");
ok(calls[0]?.args.buttons?.map(b => b.label).join() === "Allow,Reject" && calls[0].args.content.includes("Run `ls`"), "permission buttons sent");
const before = inbound.length;
await ch.onMessage({ id: "h", chat_id: "chat-1", user_id: "owner-1", content: "allow" }, sig);
ok(answered === "allow_once" && inbound.length === before && !ch.pending.size, "tap answers the request");
await ch.onMessage({ id: "i", chat_id: "chat-1", user_id: "owner-1", content: "Allow" }, sig);
ok(inbound.length === before + 1, "later 'Allow' is an ordinary message");
const other = await ch.presentPermissionRequest({ requestId: "p2", sessionId: "s", runId: "r", owner: {}, target: { chatId: "elsewhere" }, title: "x", decisions: [{ kind: "allow_once", label: "Allow" }], onSettled: () => noop, respond: async () => true });
ok(other.kind === "unsupported", "requests for other chats aren't shown");

// Tool activity beside the typing dots.
const statuses = [];
ch.typing = { activity: s => { statuses.push(s); }, set: noop, done: noop };
ch.typingTimer = setInterval(noop, 100000);
ch.onToolCall("chat-1", { kind: "execute", title: "ls -la" });
ch.onToolCall("chat-1", { kind: "fetch", title: "https://example.com" });
ch.onToolCall("chat-1", { kind: "search", title: "WebSearch: weather" });
clearInterval(ch.typingTimer);
ok(statuses[0] === "Running a command" && statuses[1] === "Reading a web page" && statuses[2] === "Searching the web", "tool status labels");

// /cancel and /stop are registered.
ok(ch.commands.has("cancel") && ch.commands.has("stop"), "/cancel and /stop registered");

// Buttons under the next reply (bluechatbox_choices): the reply is held back and sent whole with them.
calls.length = 0;
ok(/buttons will appear/.test(await ch.toolRequest("choices", { choices: ["Red", "Green", "Blue"] })), "choices accepted");
ch.onResponseChunk("chat-1", "Which colour", "sess5", { segmentId: "s5" });
ch.streams.get("s5").at = 0;
ch.onResponseChunk("chat-1", " do you want?", "sess5", { segmentId: "s5" });
await sleep(30);
ok(calls.length === 0, "reply with buttons isn't streamed");
await ch.onResponseComplete("chat-1", "Which colour do you want?", "sess5", { segmentId: "s5" });
ok(calls.length === 1 && calls[0].args.buttons?.map(b => b.label).join() === "Red,Green,Blue", "reply sent with the buttons");
ok(!ch.choices, "buttons used once");
await ch.toolRequest("choices", ["x"]).then(() => ok(false, "one choice refused"), () => ok(true, "one choice refused"));

// The agent's other tools go through the channel.
calls.length = 0;
ok(/Sent/.test(await ch.toolRequest("send", { text: "- done" })) && calls[0].args.content === "• done", "send tool");
ch.lastInbound = "msg-9";
await ch.toolRequest("react", { emoji: "👍" });
ok(calls.at(-1).tool === "react_to_message" && calls.at(-1).args.message_id === "msg-9", "react tool");
fs.writeFileSync(path.join(tmp, "note.txt"), "hello");
await ch.toolRequest("send_file", { path: "note.txt", cwd: tmp, caption: "here" });
ok(calls.at(-1).tool === "send_file" && calls.at(-1).args.filename === "note.txt" && calls.at(-1).args.caption === "here", "send_file tool");

// Qwen Code's questions: buttons, one question at a time, typed answers count.
calls.length = 0;
let resp;
const q = await ch.presentUserInputRequest({
  requestId: "q1", sessionId: "sess", runId: "r1", owner: {}, target: { chatId: "chat-1" }, submitOptionId: "submit",
  questions: [
    { answerKey: "drink", header: "Drink", question: "Tea or coffee?", options: [{ label: "Tea", description: "" }, { label: "Coffee", description: "", recommended: true }], multiSelect: false },
    { answerKey: "size", header: "Size", question: "Which size?", options: [{ label: "Small", description: "" }, { label: "Large", description: "" }], multiSelect: false },
  ],
  onSettled: () => noop, respond: async r => { resp = r; return true; },
});
ok(q.kind === "presented" && calls[0].args.buttons?.map(b => b.label).join() === "Tea,Coffee" && /Coffee \(recommended\)/.test(calls[0].args.content), "first question with buttons");
const n0 = inbound.length;
await ch.onMessage({ id: "q-a", chat_id: "chat-1", user_id: "owner-1", content: "coffee" }, sig);
ok(calls.at(-1).args.buttons?.map(b => b.label).join() === "Small,Large" && !resp, "second question follows");
await ch.onMessage({ id: "q-b", chat_id: "chat-1", user_id: "owner-1", content: "medium, please" }, sig);
ok(resp?.outcome?.optionId === "submit" && resp.answers.drink === "Coffee" && resp.answers.size === "medium, please" && inbound.length === n0, "answers returned, not passed on");

// Task cards: after 20 s a card with the step; Stop on it cancels that run; the card ends as Stopped.
calls.length = 0;
ch.tasksOn = true;
let cancelled;
ch.requestActivePromptCancellation = async (sid) => { cancelled = sid; return true; };
ch.inboundText.set("m-long", "please refactor the parser");
ch.onPromptStart("chat-1", "sess-L", "m-long");
const run = ch.run;
ok(run && run.title === "Refactor the parser", "run titled from the message");
clearTimeout(run.cardTimer);
ch.run = run;
await (async () => { const r = run; r.card = "card-1"; })();
ch.onToolCall("chat-1", { kind: "execute", title: "npm test" });
ok(run.step === "Running a command", "step follows tool calls");
await ch.onChatEvent({ type: "task.stop", task_id: "someone-else" });
ok(!cancelled, "Stop for another task ignored");
await ch.onChatEvent({ type: "task.stop", task_id: run.id, message_id: "card-1" });
ok(cancelled === "sess-L" && run.state === "stopped", "Stop cancels the run");
ch.onPromptEnd("chat-1", "sess-L");
await sleep(30);
const lastEdit = calls.filter(c => c.tool === "edit_message").at(-1);
ok(lastEdit?.args.task?.status === "stopped" && /Stopped/.test(lastEdit.args.content) && !ch.run, "card ends as Stopped");
clearInterval(ch.typingTimer);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
