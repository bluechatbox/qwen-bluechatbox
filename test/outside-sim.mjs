// Offline test: sends that don't go through the running channel keep the encryption policy.
// The stand-in BlueChatBox would accept anything, so what stops a plain message here is the plugin.
// Run after `npm run bundle` (the tools run from dist): node --experimental-transform-types --no-warnings --import ./test/ts-resolve.mjs test/outside-sim.mjs
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn } from "node:child_process";
import { jwt, listen, st } from "./standin.mjs";
const home = process.env.QWEN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "bcb-qw-outside-")), DIR = path.join(home, "bluechatbox");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const base = await listen();
const realFetch = globalThis.fetch; globalThis.fetch = (u, o) => realFetch(String(u).replace("https://bluechatbox.com", base), o);
let pass = 0, fail = 0; const ok = (c, w) => { c ? pass++ : fail++; console.log((c ? "ok: " : "FAIL: ") + w); };
const cl = await import(path.join(root, "src/client.ts"));
cl.setStateDir(DIR);
cl.saveCreds({ baseUrl: base, agentName: "FOX", refreshToken: "r", accessToken: jwt("agent"), accessExpiresAt: Date.now() + 3600_000, ownerChatId: "chat", ownerUserId: "o", ownerName: "Koala" });

const MAIN = "chat", SIDE = "side", GROUP = "group";
let on = [], silent = false, noList = false, turnOn = false;
st.e2e = a => { if (silent) throw new Error("server unreachable"); const y = on.includes(a.chat_id); const r = { available: true, on: y, generation: 2, epoch: 1, ...(y ? { group_chat_id: MAIN } : {}) }; if (turnOn) { on = [MAIN, SIDE]; turnOn = false; } return r; };
st.list = () => { if (noList) throw new Error("server unreachable"); return { chats: [{ chat_id: MAIN, is_main: true }, { chat_id: SIDE }] }; };
const saved = path.join(DIR, "e2e", "state.json"), SEEN = JSON.stringify({ on: { [MAIN]: true }, need: { [MAIN]: 2 } });
const reset = (o = {}) => { on = o.on ?? []; silent = !!o.silent; noList = !!o.noList; turnOn = !!o.turnOn; st.calls.length = 0; fs.rmSync(path.dirname(saved), { recursive: true, force: true }); if (o.seen) { fs.mkdirSync(path.dirname(saved), { recursive: true }); fs.writeFileSync(saved, SEEN); } };
const SENT = new Set(["send_message", "send_file", "create_poll", "edit_message", "new_chat", "set_chat_title"]);
const out = () => st.calls.filter(c => SENT.has(c.n)).map(c => c.n);
const tried = async f => { try { await f(); return ""; } catch (e) { return String(e?.message ?? e) || "error"; } };

// The client by itself, as in any process that doesn't hold the encryption state.
const c = new cl.BcbClient(cl.loadCreds());
const text = chat => () => c.call("send_message", { chat_id: chat, content: "secret" });
reset(); ok(!(await tried(text(MAIN))) && out().length === 1, "unencrypted chat: sent as before");
for (const [t, a] of [["send_message", { content: "secret" }], ["send_file", { data_base64: "eA==", filename: "x" }], ["create_poll", { question: "secret", options: ["a", "b"] }], ["edit_message", { message_id: "m", content: "secret" }], ["new_chat", { title: "secret" }], ["set_chat_title", { title: "secret" }]]) {
  reset({ on: [MAIN, SIDE] }); const e = await tried(() => c.call(t, { ...(t === "new_chat" || t === "edit_message" ? {} : { chat_id: MAIN }), ...a }));
  ok(/end-to-end encrypted/.test(e) && !out().length, `encrypted chat: ${t} is refused, nothing leaves`);
}
reset({ on: [MAIN, SIDE] }); ok(await tried(text(SIDE)) && !out().length, "a side chat too");
reset({ seen: true }); ok(/signed confirmation/.test(await tried(text(MAIN))) && !out().length, "the server says off, but the owner's notice was never checked: held");
ok(/signed confirmation/.test(await tried(text(SIDE))) && !out().length, "...a side chat too");
ok(!(await tried(text(GROUP))) && out().length === 1, "a group with other people isn't covered by the owner's switch: sent");
ok(fs.readFileSync(saved, "utf8") === SEEN && fs.readdirSync(path.dirname(saved)).length === 1, "the saved policy is only read");
reset({ seen: true, noList: true }); ok(/signed confirmation/.test(await tried(text(GROUP))) && !out().length, "can't tell whose chat it is: treated as the owner's");
reset({ seen: true, silent: true }); ok(await tried(text(MAIN)) && !out().length, "server silent, saved as encrypted: refused");
reset({ silent: true }); ok(/Couldn't check/.test(await tried(text(MAIN))) && !out().length, "server silent, nothing saved: refused");
reset({ turnOn: true }); await tried(text(MAIN)); ok(await tried(text(MAIN)) && out().length === 1, "switched on in between: the next one is refused");
reset({ silent: true }); await c.call("whoami"); await c.call("read_messages", { chat_id: MAIN }); ok(!st.calls.some(x => x.n === "e2e"), "reading needs no check");

// The tools as Qwen Code starts them (dist/mcp.js, a separate process), with no channel running.
const file = path.join(home, "chart.png"); fs.writeFileSync(file, "x");
const p = spawn(process.execPath, [path.join(root, "dist/mcp.js")], { env: { ...process.env, BLUECHATBOX_STATE_DIR: DIR }, stdio: ["pipe", "pipe", "inherit"] });
let buf = "", id = 0; const waits = new Map();
p.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waits.get(m.id)?.(m.result); } });
const tool = (name, args) => new Promise(r => { waits.set(++id, r); p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }) + "\n"); });
for (const [k, a] of [["bluechatbox_send", { text: "secret" }], ["bluechatbox_send_file", { path: file, caption: "secret" }]]) {
  reset(); let r = await tool(k, a); ok(!r.isError && out().length === 1, `${k}, unencrypted chat: sent${r.isError ? ` (${r.content[0].text})` : ""}`);
  reset({ on: [MAIN] }); r = await tool(k, a); ok(r.isError && /only while the BlueChatBox channel is running/.test(r.content[0].text) && !out().length, `${k}, encrypted chat: refused with what to do, nothing leaves`);
  reset({ seen: true }); r = await tool(k, a); ok(r.isError && /signed confirmation/.test(r.content[0].text) && !out().length, `${k}, held: refused`);
  reset({ silent: true }); r = await tool(k, a); ok(r.isError && /Couldn't check/.test(r.content[0].text) && !out().length, `${k}, server silent: refused, and says it couldn't check`);
}
p.kill();

console.log(`\n${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
