import { createRequire as __bcbCreateRequire } from 'node:module'; const require = __bcbCreateRequire(import.meta.url);

// src/cli.ts
import fs3 from "node:fs";
import os2 from "node:os";
import path3 from "node:path";
import readline from "node:readline/promises";

// src/client.ts
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
var DEFAULT_BASE = "https://bluechatbox.com";
var PLUGIN_VERSION = "0.4.9";
var hooks = {};
var dirOverride;
function stateDir() {
  if (dirOverride) return dirOverride;
  const home = process.env.QWEN_HOME || path.join(os.homedir(), ".qwen");
  return path.join(home, "bluechatbox");
}
var credPath = () => path.join(stateDir(), "credentials.json");
function loadCreds() {
  try {
    return JSON.parse(fs.readFileSync(credPath(), "utf8"));
  } catch {
    return null;
  }
}
function saveCreds(c) {
  if (removed.has(agentIdOf(c))) return;
  const p = credPath();
  fs.mkdirSync(path.dirname(p), { recursive: true, mode: 448 });
  fs.writeFileSync(p, JSON.stringify(c, null, 2), { mode: 384 });
}
function clearCreds() {
  try {
    fs.rmSync(credPath());
  } catch {
  }
}
async function j(res) {
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }
  if (!res.ok) throw new Error(`BlueChatBox ${res.status}: ${text.slice(0, 300)}`);
  return body;
}
async function signup(name, baseUrl = DEFAULT_BASE, owner) {
  const b = await j(await fetch(`${baseUrl}/agent/identity`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // owner: the person's BlueChatBox username or email. If that account exists they get a request to
    // approve in the app, and the link code works only for them.
    body: JSON.stringify({ type: "anonymous", name, ...owner ? { owner } : {} })
  }));
  const t = b.credentials ?? b;
  if (!t.refresh_token || !t.access_token) throw new Error("Unexpected sign-up response from BlueChatBox");
  hooks.call = void 0;
  hooks.e2eFile = void 0;
  return {
    baseUrl,
    agentName: name,
    refreshToken: t.refresh_token,
    accessToken: t.access_token,
    accessExpiresAt: Date.now() + ((t.expires_in ?? 3e3) - 60) * 1e3,
    claimCode: b.claim?.code,
    claimUri: b.claim?.claim_uri
  };
}
var removed = /* @__PURE__ */ new Set();
function agentIdOf(c) {
  try {
    return String(JSON.parse(Buffer.from(String(c?.accessToken).split(".")[1], "base64url").toString("utf8")).sub ?? "");
  } catch {
    return "";
  }
}
var refusedSignIn = (e) => /Connect through OAuth|No profile|BlueChatBox 40[013]\b|MCP 40[13]\b|invalid_grant|invalid_token/.test(String(e?.message ?? e));
var saysRemoved = (e) => /(?:^|: )agent_removed:|"error":\s*"agent_removed"/.test(String(e?.message ?? e));
var askRemoved = async (c) => {
  try {
    await new BcbClient(c).callRaw("whoami");
    return false;
  } catch (e) {
    return saysRemoved(e);
  }
};
var removedTiming = { gap: 2e3 };
async function confirmRemoved(c, e) {
  if (removed.has(agentIdOf(c))) return true;
  if (!saysRemoved(e)) return false;
  await new Promise((r) => setTimeout(r, removedTiming.gap));
  return askRemoved(c);
}
var accountRemoved = async (c) => await askRemoved(c) && await confirmRemoved(c, "agent_removed:");
function forgetAgent(c) {
  const id = agentIdOf(c);
  if (!id) return;
  removed.add(id);
  if (agentIdOf(loadCreds()) !== id) return;
  clearCreds();
  try {
    fs.writeFileSync(removedPath(), JSON.stringify({ name: c.agentName }), { mode: 384 });
  } catch {
  }
}
var removedPath = () => path.join(stateDir(), "removed.json");
function removedAgent() {
  try {
    return String(JSON.parse(fs.readFileSync(removedPath(), "utf8")).name);
  } catch {
    return void 0;
  }
}
function clearRemovedAgent() {
  try {
    fs.rmSync(removedPath());
  } catch {
  }
}
function greeting(dm, kind, english) {
  const t = dm?.greetings?.[kind];
  return typeof t === "string" && t.trim() && t.length <= 1e3 ? t.trim() : english;
}
var BcbClient = class {
  constructor(creds) {
    this.creds = creds;
  }
  sid;
  rpcId = 1;
  async token() {
    const c = this.creds;
    if (removed.has(agentIdOf(c))) throw new Error("This agent was removed in BlueChatBox.");
    if (c.accessToken && (c.accessExpiresAt ?? 0) > Date.now()) return c.accessToken;
    const b = await j(await fetch(`${c.baseUrl}/agent/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refresh_token: c.refreshToken, user_id: agentIdOf(c) || void 0 })
      // with its id, a removed agent is told so
    }));
    const t = b.credentials ?? b;
    c.accessToken = t.access_token;
    c.refreshToken = t.refresh_token ?? c.refreshToken;
    c.accessExpiresAt = Date.now() + ((t.expires_in ?? 3e3) - 60) * 1e3;
    const disk = loadCreds();
    saveCreds({ ...disk ?? c, refreshToken: c.refreshToken, accessToken: c.accessToken, accessExpiresAt: c.accessExpiresAt });
    return c.accessToken;
  }
  async rpc(method, params, signal, notify = false) {
    const headers = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${await this.token()}`
    };
    if (this.sid) headers["mcp-session-id"] = this.sid;
    const body = { jsonrpc: "2.0", method, params };
    if (!notify) body.id = this.rpcId++;
    const res = await fetch(`${this.creds.baseUrl}/mcp`, { method: "POST", headers, body: JSON.stringify(body), signal });
    const sid = res.headers.get("mcp-session-id");
    if (sid) this.sid = sid;
    if (notify) return null;
    if (!res.ok) throw new Error(`MCP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const text = await res.text();
    const dataLine = text.startsWith("{") ? text : text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).pop() ?? "{}";
    const msg = JSON.parse(dataLine);
    if (msg.error) throw new Error(`MCP error: ${JSON.stringify(msg.error)}`);
    return msg.result;
  }
  async init(signal) {
    this.sid = void 0;
    await this.rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "qwen-bluechatbox", version: PLUGIN_VERSION } }, signal);
    await this.rpc("notifications/initialized", {}, signal, true);
  }
  async call(tool, args = {}, signal) {
    if (hooks.call) return hooks.call(this, tool, args, signal);
    return this.callRaw(tool, args, signal);
  }
  /** The tool call as sent, without the encryption layer. */
  async callRaw(tool, args = {}, signal) {
    if (!this.sid) await this.init(signal);
    let r;
    try {
      r = await this.rpc("tools/call", { name: tool, arguments: args }, signal);
    } catch (e) {
      if (signal?.aborted) throw e;
      this.sid = void 0;
      await this.init(signal);
      r = await this.rpc("tools/call", { name: tool, arguments: args }, signal);
    }
    const t = r?.content?.find((c) => c.type === "text")?.text;
    if (r?.isError) throw new Error(`${tool}: ${t}`);
    if (r?.structuredContent !== void 0) return r.structuredContent;
    try {
      return JSON.parse(t);
    } catch {
      return t;
    }
  }
};

// src/e2e.ts
import fs2 from "node:fs";
import path2 from "node:path";
import { createRequire } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";

// src/safe-fetch.ts
import net from "node:net";
var blocked = new net.BlockList();
for (const [a, p] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4]
]) blocked.addSubnet(a, p, "ipv4");
for (const [a, p] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
  ["100::", 64],
  ["2001::", 32],
  ["2001:db8::", 32],
  ["2002::", 16]
]) blocked.addSubnet(a, p, "ipv6");

// src/e2e.ts
var req = createRequire(import.meta.url);
var stateDir2 = () => path2.join(stateDir(), "e2e");
var enc = new TextEncoder();
var dec = new TextDecoder();
var MAX_FILE = 20 * 1024 * 1024;
function writeSecret(p, data) {
  fs2.mkdirSync(path2.dirname(p), { recursive: true, mode: 448 });
  const tmp = `${p}.${process.pid}.tmp`;
  fs2.writeFileSync(tmp, data, { mode: 384 });
  fs2.renameSync(tmp, p);
}
var inRun = new AsyncLocalStorage();
var ACCEPT_OFF = "accept-off";
function acceptOffLocally() {
  writeSecret(path2.join(stateDir2(), ACCEPT_OFF), (/* @__PURE__ */ new Date()).toISOString());
}

// src/setup.ts
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function connectAgent(o) {
  if (!o.confirm && !o.owner) {
    throw new Error("BlueChatBox isn't connected yet. Run: node ~/.qwen/extensions/bluechatbox/dist/cli.js setup");
  }
  const cr = await signup(o.name, void 0, o.owner || void 0);
  saveCreds(cr);
  clearRemovedAgent();
  const link = cr.claimUri ?? `https://bluechatbox.com/settings?claim=${cr.claimCode}`;
  if (o.owner) {
    o.say(`Approve "${cr.agentName}" from the notification in the BlueChatBox app (or the request at the top of Chats).`);
    o.say(`If nothing arrives within a minute, open this link (it works only for your account): ${link}`);
  } else {
    o.say(`Open this link on your phone or computer, sign in to BlueChatBox, and approve "${cr.agentName}":`);
    o.say(`  ${link}`);
    o.say("Keep the link private: whoever claims it controls this agent.");
  }
  const bcb = new BcbClient(cr);
  let owner = null;
  const tries = Math.ceil((o.waitMinutes ?? 15) * 60 / 5);
  for (let i = 0; i < tries && !owner; i++) {
    try {
      const w = await bcb.call("whoami");
      if (w?.claimed && w?.owner?.user_id) owner = w.owner;
    } catch {
    }
    if (!owner) await sleep(5e3);
  }
  if (!owner) {
    clearCreds();
    throw new Error("Timed out waiting for approval in BlueChatBox. Run the setup again.");
  }
  if (o.confirm && !await o.confirm(owner.name)) {
    clearCreds();
    throw new Error("Not confirmed. The sign-in was deleted and this agent isn't connected.");
  }
  cr.ownerUserId = owner.user_id;
  cr.ownerName = owner.name;
  const dm = await bcb.call("open_owner_dm");
  cr.ownerChatId = dm?.chat_id ?? dm?.id ?? (typeof dm === "string" ? dm : void 0);
  if (!cr.ownerChatId) throw new Error("BlueChatBox didn't open the chat with your account.");
  saveCreds(cr);
  try {
    await bcb.call("send_message", { chat_id: cr.ownerChatId, content: greeting(dm, "while_running", "Hi! I'm your Qwen Code agent, now connected to BlueChatBox. I answer here while `qwen channel start bluechatbox` is running on your computer.") });
  } catch {
  }
  return cr;
}

// src/cli.ts
var settingsPath = () => path3.join(process.env.QWEN_HOME || path3.join(os2.homedir(), ".qwen"), "settings.json");
function addChannelSetting(cwd) {
  const p = settingsPath();
  let s = {};
  if (fs3.existsSync(p)) {
    try {
      s = JSON.parse(fs3.readFileSync(p, "utf8"));
    } catch {
      return `Couldn't read ${p} (it may contain comments). Add this under "channels" yourself:
  "bluechatbox": { "type": "bluechatbox", "cwd": ${JSON.stringify(cwd)} }`;
    }
  }
  s.channels ??= {};
  if (s.channels.bluechatbox) return `${p} already has a "bluechatbox" channel; left it as it is.`;
  s.channels.bluechatbox = { type: "bluechatbox", cwd };
  fs3.mkdirSync(path3.dirname(p), { recursive: true });
  fs3.writeFileSync(p, JSON.stringify(s, null, 2) + "\n");
  return `Added a "bluechatbox" channel to ${p}. Qwen Code works in ${cwd} for it; change "cwd" there to use another folder.`;
}
async function main() {
  const cmd = (process.argv[2] ?? "status").toLowerCase();
  if (cmd === "setup" || cmd === "connect") {
    let existing = loadCreds();
    if (existing && await accountRemoved(existing)) {
      console.log(`"${existing.agentName}" was removed in BlueChatBox. Connecting a new agent.`);
      forgetAgent(existing);
      existing = null;
    }
    if (existing?.ownerChatId) {
      console.log(`Already connected as "${existing.agentName}" (owner ${existing.ownerName ?? existing.ownerUserId}). Run "disconnect" first to connect a new agent.`);
      console.log(addChannelSetting(process.cwd()));
      return;
    }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      const name = (await rl.question("Name for your agent on BlueChatBox [Qwen Code]: ")).trim() || "Qwen Code";
      const owner = (await rl.question("Your BlueChatBox username or email (leave empty if you don't have an account yet): ")).trim();
      console.log("");
      const cr = await connectAgent({
        name,
        owner: owner || void 0,
        say: (l) => console.log(l),
        confirm: async (who) => /^y(es)?$/i.test((await rl.question(`
Approved by ${who}. Is this you? [y/N] `)).trim())
      });
      console.log(`
Connected to ${cr.ownerName}.`);
      console.log(addChannelSetting(process.cwd()));
      console.log("\nNow run:  qwen channel start bluechatbox\nand message your agent in BlueChatBox while it runs.");
    } finally {
      rl.close();
    }
    return;
  }
  if (cmd === "status") {
    const cr = loadCreds();
    if (!cr?.ownerChatId) {
      const gone = removedAgent();
      console.log(`${gone ? `"${gone}" was removed in BlueChatBox. ` : ""}Not connected. Run: node ${process.argv[1]} setup`);
      return;
    }
    console.log(`Connected as "${cr.agentName}", owner ${cr.ownerName ?? cr.ownerUserId}. State in ${stateDir()}.`);
    try {
      const w = await new BcbClient(cr).call("whoami");
      console.log(`BlueChatBox accepts the sign-in (${w?.name ?? cr.agentName}).`);
    } catch (e) {
      process.exitCode = 1;
      if (await confirmRemoved(cr, e)) {
        console.log(`This agent was removed in BlueChatBox. To connect again, run: node ${process.argv[1]} setup`);
        return;
      }
      console.log(`BlueChatBox didn't accept the sign-in: ${String(e?.message ?? e).slice(0, 200)}`);
      if (refusedSignIn(e)) console.log('If you removed this agent in BlueChatBox, run "disconnect", then "setup".');
    }
    return;
  }
  if (cmd === "disconnect") {
    const cr = loadCreds();
    if (!cr) {
      console.log("Not connected.");
      return;
    }
    clearCreds();
    console.log(`Forgot "${cr.agentName}" on this computer. To delete the agent itself, use Settings \u2192 AI Agents in BlueChatBox.`);
    return;
  }
  if (cmd === "accept-off") {
    acceptOffLocally();
    console.log("Done. If BlueChatBox shows encryption as off for this agent, the plugin sends unencrypted again from its next check.");
    return;
  }
  console.log("Usage: cli.js setup | status | disconnect | accept-off");
  process.exitCode = 2;
}
main().catch((e) => {
  console.error(String(e?.message ?? e));
  process.exit(1);
});
