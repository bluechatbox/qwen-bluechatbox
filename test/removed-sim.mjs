// Offline test: the owner removes the agent in BlueChatBox while the channel runs (or BlueChatBox only hiccups).
// Run: node --experimental-transform-types --no-warnings --import ./test/ts-resolve.mjs test/removed-sim.mjs
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { EARLY, firstLook, jwt, listen, st } from "./standin.mjs";
const tmp = process.env.QWEN_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "bcb-qwen-removed-"));
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const base = await listen();
const realFetch = globalThis.fetch; globalThis.fetch = (u, o) => realFetch(String(u).replace("https://bluechatbox.com", base), o);
const cl = await import(path.join(root, "src/client.ts"));
cl.removedTiming.gap = 50;
const { plugin } = await import(path.join(root, "src/index.ts"));
const { connectAgent } = await import(path.join(root, "src/setup.ts"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const print = console.log.bind(console), ok = (c, w) => { c ? pass++ : fail++; print((c ? "ok: " : "FAIL: ") + w); };
const lines = []; for (const k of ["log", "error", "warn"]) console[k] = (...a) => lines.push(a.join(" "));
const w0 = process.stderr.write.bind(process.stderr); process.stderr.write = (s, ...r) => { lines.push(String(s)); return true; };
const noop = () => {}, bridge = new Proxy({}, { get: (_t, k) => k === "then" ? undefined : ["on", "off", "removeListener"].includes(k) ? noop : () => Promise.resolve(undefined) });
const make = (o = {}) => plugin.createChannel("bluechatbox", { type: "bluechatbox", token: "", allowedUsers: [], sessionScope: "user", cwd: tmp, ...o }, bridge);
const file = path.join(tmp, "bluechatbox", "credentials.json"), have = () => fs.existsSync(file) && JSON.parse(fs.readFileSync(file, "utf8"));
const put = (sub = "old-agent") => cl.saveCreds({ baseUrl: base, agentName: "FOX", refreshToken: "r", accessToken: jwt(sub), accessExpiresAt: Date.now() + 3600_000, ownerChatId: "chat", ownerUserId: "o", ownerName: "Koala", cursors: { chat: 1 } });

put(); let ch = make(); await ch.connect(); await sleep(500);
st.mode = "refused"; st.status = "old"; await sleep(2500); ok(!!have() && lines.some(l => /reconnecting/.test(l)), "refused, and BlueChatBox can't say more: it keeps trying and keeps the sign-in");
st.status = "once"; await sleep(1500); st.status = "once"; await sleep(5000); ok(!!have(), "one \"removed\" that isn't confirmed: the sign-in stays");
await ch.disconnect(); st.mode = "ok"; ch = make(); await ch.connect(); await sleep(300); lines.length = 0;
st.mode = "refused"; st.status = "removed"; await sleep(2500);
ok(!have() && lines.some(l => /"FOX" was removed in BlueChatBox\. To connect again, run: npx github:bluechatbox\/qwen-bluechatbox/.test(l)), "really removed: the sign-in is forgotten and the log says what to do");
const n0 = st.calls.length; await sleep(1500); ok(st.calls.length === n0, "...and it stops asking BlueChatBox");
let err = ""; try { await make({ owner: "koala" }).connect(); } catch (e) { err = String(e.message); }
ok(/was removed in BlueChatBox/.test(err) && st.signups === 0, "a restart doesn't ask the owner for a new agent by itself");
st.greetings = { while_running: "你好！" }; await connectAgent({ name: "Fox 2", owner: "koala", say: noop });
ok(have()?.ownerChatId === "new-chat" && have().hello === "你好！" && !st.calls.some(c => c.n === "send_message"), "setup connects a new one; the first hello, in the owner's language, waits for the channel");
const hellos = () => st.calls.filter(c => c.n === "send_message" && c.a.content === "你好！").length;
st.early = EARLY; st.calls.length = 0; ch = make(); await ch.connect(); ok(true, "...and the channel starts again"); await sleep(1500);
ok(firstLook()?.["new-chat"] === 0, "what the owner wrote before the first start is read, not skipped"); await ch.disconnect(); st.early = undefined;
ok(hellos() === 1 && !have().hello, "the channel says hello once it runs"); ch = make(); await ch.connect(); await sleep(800); await ch.disconnect(); ok(hellos() === 1, "...and not again at the next start");
put("third"); st.mode = "refused"; st.status = "removed"; err = ""; try { await make().connect(); } catch (e) { err = String(e.message); }
ok(/"FOX" was removed in BlueChatBox/.test(err) && !have(), "removed while the channel was off: starting it says so");
put("fourth"); st.status = "busy"; err = ""; try { await make().connect(); } catch (e) { err = String(e.message); }
ok(/check your sign-in just now/.test(err) && !!have(), "refused but unclear at the start: nothing is deleted");
print(`\n${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
