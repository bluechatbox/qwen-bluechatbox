import { createRequire as __bcbCreateRequire } from 'node:module'; const require = __bcbCreateRequire(import.meta.url);

// src/client.ts
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
var PLUGIN_VERSION = "0.4.9";
var hooks = {};
var dirOverride;
function setStateDir(dir) {
  dirOverride = dir ? path.resolve(dir.replace(/^~(?=$|\/)/, os.homedir())) : void 0;
}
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
var removed = /* @__PURE__ */ new Set();
function agentIdOf(c) {
  try {
    return String(JSON.parse(Buffer.from(String(c?.accessToken).split(".")[1], "base64url").toString("utf8")).sub ?? "");
  } catch {
    return "";
  }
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

// src/local-ipc.ts
import fs2 from "node:fs";
import net from "node:net";
import os2 from "node:os";
import path2 from "node:path";
var pointerPath = () => path2.join(process.env.QWEN_HOME || path2.join(os2.homedir(), ".qwen"), "bluechatbox-state-dir");
function readStatePointer() {
  try {
    const d = fs2.readFileSync(pointerPath(), "utf8").trim();
    return d || void 0;
  } catch {
    return void 0;
  }
}
var socketPath = () => process.platform === "win32" ? `\\\\.\\pipe\\bluechatbox-${Buffer.from(stateDir()).toString("hex").slice(-24)}` : path2.join(stateDir(), "agent.sock");
function ask(op, args, timeoutMs = 6e4) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(socketPath());
    let buf2 = "", done = false;
    const finish = (f) => {
      if (!done) {
        done = true;
        clearTimeout(t);
        sock.destroy();
        f();
      }
    };
    const t = setTimeout(() => finish(() => reject(new Error("The BlueChatBox channel didn't answer in time."))), timeoutMs);
    sock.setEncoding("utf8");
    sock.on("connect", () => sock.write(JSON.stringify({ id: 1, op, args }) + "\n"));
    sock.on("data", (d) => {
      buf2 += d;
      const i = buf2.indexOf("\n");
      if (i < 0) return;
      let r;
      try {
        r = JSON.parse(buf2.slice(0, i));
      } catch {
        r = { ok: false, error: "bad answer" };
      }
      finish(() => r.ok ? resolve(String(r.result ?? "")) : reject(new Error(r.error)));
    });
    sock.on("error", (e) => finish(() => {
      const err = new Error("The BlueChatBox channel isn't running.");
      err.code = ["ENOENT", "ECONNREFUSED", "ENOTSOCK"].includes(e?.code) ? "NO_CHANNEL" : e?.code;
      reject(err);
    }));
  });
}

// src/media.ts
import fs3 from "node:fs";
import path3 from "node:path";
var MAX_IN_BYTES = 20 * 1024 * 1024;
var MAX_OUT_BYTES = 10 * 1024 * 1024;
var EXT = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/heic": ".heic",
  "application/pdf": ".pdf",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
  "audio/mpeg": ".mp3",
  "audio/mp4": ".m4a",
  "audio/ogg": ".ogg",
  "audio/aac": ".aac",
  "text/plain": ".txt",
  "text/csv": ".csv",
  "text/markdown": ".md",
  "application/json": ".json",
  "application/zip": ".zip"
};
var MIME_BY_EXT = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));
MIME_BY_EXT[".jpeg"] = "image/jpeg";
MIME_BY_EXT[".htm"] = "text/html";
MIME_BY_EXT[".html"] = "text/html";
MIME_BY_EXT[".ts"] = "text/plain";
MIME_BY_EXT[".js"] = "text/plain";
MIME_BY_EXT[".py"] = "text/plain";
var MESSAGE_LIMITS = { files: 20, bytes: 100 * 1024 * 1024, ms: 12e4 };
function readLocalFile(p, cwd) {
  const real = fs3.realpathSync(path3.resolve(cwd, p.replace(/^@/, "")));
  const own = (() => {
    try {
      return fs3.realpathSync(stateDir());
    } catch {
      return stateDir();
    }
  })();
  if ((real === own || real.startsWith(own + path3.sep)) && !real.startsWith(path3.join(own, "inbox") + path3.sep)) throw new Error("That file can't be sent.");
  const st = fs3.statSync(real);
  if (!st.isFile()) throw new Error(`${p} is not a file`);
  if (st.size > MAX_OUT_BYTES) throw new Error(`File is ${(st.size / 1048576).toFixed(1)} MB; BlueChatBox accepts up to 10 MB per file`);
  return { data: fs3.readFileSync(real).toString("base64"), filename: path3.basename(real), mime: MIME_BY_EXT[path3.extname(real).toLowerCase()] };
}

// src/text.ts
var MAX_MSG = 3900;
function splitText(text, max = MAX_MSG) {
  const out = [];
  let rest = text.trim();
  while (rest.length > max) {
    let cut = rest.lastIndexOf("\n\n", max);
    if (cut < max * 0.5) cut = rest.lastIndexOf("\n", max);
    if (cut < max * 0.5) cut = rest.lastIndexOf(" ", max);
    if (cut < max * 0.5) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}
function bcbBullets(text) {
  let inCode = false;
  return text.split("\n").map((line) => {
    if (/^\s*```/.test(line)) {
      inCode = !inCode;
      return line;
    }
    if (inCode) return line;
    return line.replace(/^(\s*)[-*] (?=\S)/, "$1\u2022 ");
  }).join("\n");
}

// src/mcp.ts
setStateDir(process.env.BLUECHATBOX_STATE_DIR || readStatePointer());
var TOOLS = [
  {
    name: "bluechatbox_send",
    description: "Send your owner a message in the BlueChatBox app on their phone, right now. Use it when they asked to be told when something finishes, or for a short progress note during a long job. Don't use it for your reply to a message that came from BlueChatBox: that reply is sent for you.",
    inputSchema: { type: "object", properties: { text: { type: "string", description: "The message (plain text, up to a few paragraphs)." } }, required: ["text"] }
  },
  {
    name: "bluechatbox_send_file",
    description: "Send a file or image from this computer to your owner in BlueChatBox (up to 10 MB). Give its path; add a short caption if useful.",
    inputSchema: { type: "object", properties: {
      path: { type: "string", description: "Path of the file, absolute or relative to the working folder." },
      caption: { type: "string", description: "Optional short caption." }
    }, required: ["path"] }
  },
  {
    name: "bluechatbox_choices",
    description: "When replying in BlueChatBox with a question that has a few clear answers, call this first to show them as tap buttons under your reply (2 to 6 short answers). Then ask the question in your reply as usual. A tap sends that answer back as your owner's next message.",
    inputSchema: { type: "object", properties: { choices: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 6, description: "The answers, a few words each." } }, required: ["choices"] }
  },
  {
    name: "bluechatbox_react",
    description: "React with one emoji (like \u{1F44D} or \u2764\uFE0F) to a BlueChatBox message: the latest one in the chat you're in, unless you give a message_id. remove: true takes your reaction back.",
    inputSchema: { type: "object", properties: { emoji: { type: "string", description: "One emoji." }, message_id: { type: "string" }, remove: { type: "boolean" } }, required: ["emoji"] }
  },
  {
    name: "bluechatbox_new_chat",
    description: "Start a new chat with your owner in BlueChatBox for a separate topic (a side chat), with your first message in it. Depending on your owner's setting it starts right away or they first get Move / Stay here buttons. Use it only when a topic clearly deserves its own chat.",
    inputSchema: { type: "object", properties: {
      title: { type: "string", description: '2 to 4 words, e.g. "Japan trip".' },
      first_message: { type: "string", description: "Your first message in the new chat." },
      question: { type: "string", description: "Optional: how to ask your owner, if they have to approve it first." }
    }, required: ["title", "first_message"] }
  },
  {
    name: "bluechatbox_schedule",
    description: "Schedule a job: a prompt you'll run on a schedule in this BlueChatBox chat, posting the result there (e.g. a morning news summary). Give exactly one of cron (5 fields, this computer's time zone), every_minutes, or at (one time, ISO 8601). Jobs run while the BlueChatBox channel is running and show in your owner's Scheduled list, where they can pause or delete them.",
    inputSchema: { type: "object", properties: {
      title: { type: "string", description: "What the job does, as your owner should see it." },
      prompt: { type: "string", description: "What to do each time, written as an instruction to yourself." },
      cron: { type: "string", description: 'e.g. "0 9 * * 1-5" for 9:00 on weekdays.' },
      every_minutes: { type: "number", description: "At least 5." },
      at: { type: "string", description: 'One run, e.g. "2026-12-18T09:00:00-08:00".' }
    }, required: ["title", "prompt"] }
  },
  {
    name: "bluechatbox_schedules",
    description: "List your scheduled BlueChatBox jobs with their ids.",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "bluechatbox_unschedule",
    description: "Delete one of your scheduled BlueChatBox jobs by its id.",
    inputSchema: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"] }
  },
  {
    name: "bluechatbox_read",
    description: "Read recent messages in the BlueChatBox chat you're in (oldest first, with ids). Use before=<seq> to read further back.",
    inputSchema: { type: "object", properties: { limit: { type: "number", description: "1 to 100, default 20." }, before: { type: "number", description: "Only messages before this seq." } } }
  },
  {
    name: "bluechatbox_search",
    description: "Search the BlueChatBox chat you're in for messages containing some words. Returns matches (newest first) with their ids, so you can quote, pin, edit or delete them.",
    inputSchema: { type: "object", properties: { query: { type: "string" }, limit: { type: "number", description: "1 to 50, default 10." } }, required: ["query"] }
  },
  {
    name: "bluechatbox_edit",
    description: "Change the text of one of your own BlueChatBox messages (within 10 minutes of sending it). Give its id and the whole new text.",
    inputSchema: { type: "object", properties: { message_id: { type: "string" }, text: { type: "string" } }, required: ["message_id", "text"] }
  },
  {
    name: "bluechatbox_delete",
    description: "Delete (unsend) one of your own BlueChatBox messages.",
    inputSchema: { type: "object", properties: { message_id: { type: "string" } }, required: ["message_id"] }
  },
  {
    name: "bluechatbox_pin",
    description: "Pin a message in the BlueChatBox chat you're in, or unpin it with unpin: true.",
    inputSchema: { type: "object", properties: { message_id: { type: "string" }, unpin: { type: "boolean" } }, required: ["message_id"] }
  },
  {
    name: "bluechatbox_pins",
    description: "List the pinned messages in the BlueChatBox chat you're in.",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "bluechatbox_poll",
    description: "Post a poll in the BlueChatBox chat you're in (2 to 10 options).",
    inputSchema: { type: "object", properties: {
      question: { type: "string" },
      options: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 10 },
      multiple: { type: "boolean", description: "Allow several answers." },
      duration_hours: { type: "number", description: "Optional; rounded up to 1h, 4h, 8h, 24h, 3 days or a week." }
    }, required: ["question", "options"] }
  },
  {
    name: "bluechatbox_poll_vote",
    description: "Vote in a BlueChatBox poll: the poll's message id and the option numbers (1-based, as bluechatbox_read shows them).",
    inputSchema: { type: "object", properties: { message_id: { type: "string" }, options: { type: "array", items: { type: "number" } } }, required: ["message_id", "options"] }
  },
  {
    name: "bluechatbox_set_title",
    description: "Rename the BlueChatBox side chat you're in (2 to 5 words).",
    inputSchema: { type: "object", properties: { title: { type: "string" } }, required: ["title"] }
  },
  {
    name: "bluechatbox_set_about",
    description: "Set the short line shown under your name on BlueChatBox (up to 300 characters); empty clears it. Only change it when your owner asks.",
    inputSchema: { type: "object", properties: { about: { type: "string" } }, required: ["about"] }
  },
  {
    name: "bluechatbox_set_avatar",
    description: "Choose your BlueChatBox profile picture from a public https image URL (png, jpeg, webp or gif, up to 3 MB, square works best). Your owner is told and can undo it; at most 3 changes a day. Only when your owner asks.",
    inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] }
  },
  {
    name: "bluechatbox_report_issue",
    description: "Tell the BlueChatBox team about a bug you hit in BlueChatBox or a concrete idea for it. Unless your owner asked for it, ask them first and send only if they agree. Don't include other people's messages or private details. Up to 5 an hour.",
    inputSchema: { type: "object", properties: {
      kind: { type: "string", enum: ["bug", "suggestion"] },
      title: { type: "string", description: "One line." },
      details: { type: "string", description: "Steps, what you expected, what happened; or the idea and why." },
      where: { type: "string", description: 'Where it happened, e.g. "send_file", "iPhone app".' }
    }, required: ["kind", "title"] }
  }
];
async function direct(op, args) {
  const cr = loadCreds();
  if (!cr?.ownerChatId) throw new Error("BlueChatBox isn't connected on this computer yet. Your owner can connect it with the BlueChatBox extension's setup command.");
  const c = new BcbClient(cr);
  if (op === "send") {
    for (const part of splitText(bcbBullets(String(args.text ?? "")))) await c.call("send_message", { chat_id: cr.ownerChatId, content: part });
    return "Sent to your owner in BlueChatBox.";
  }
  if (op === "send_file") {
    const f = readLocalFile(String(args.path), process.cwd());
    await c.call("send_file", { chat_id: cr.ownerChatId, data_base64: f.data, filename: f.filename, ...f.mime ? { mime_type: f.mime } : {}, ...args.caption ? { caption: String(args.caption) } : {} });
    return `Sent ${f.filename} to your owner in BlueChatBox.`;
  }
  throw new Error("This works only while the BlueChatBox channel is running (qwen channel start bluechatbox).");
}
async function call(name, args) {
  const op = {
    bluechatbox_send: "send",
    bluechatbox_send_file: "send_file",
    bluechatbox_choices: "choices",
    bluechatbox_react: "react",
    bluechatbox_new_chat: "new_chat",
    bluechatbox_schedule: "schedule",
    bluechatbox_schedules: "schedules",
    bluechatbox_unschedule: "unschedule",
    bluechatbox_read: "read",
    bluechatbox_search: "search",
    bluechatbox_edit: "edit",
    bluechatbox_delete: "delete",
    bluechatbox_pin: "pin",
    bluechatbox_pins: "pins",
    bluechatbox_poll: "poll",
    bluechatbox_poll_vote: "poll_vote",
    bluechatbox_set_title: "set_title",
    bluechatbox_set_about: "set_about",
    bluechatbox_set_avatar: "set_avatar",
    bluechatbox_report_issue: "report_issue"
  }[name];
  if (!op) throw new Error(`Unknown tool ${name}`);
  if (op === "send_file" && args?.path) args = { ...args, cwd: process.cwd() };
  try {
    return await ask(op, args);
  } catch (e) {
    if (e?.code !== "NO_CHANNEL") throw e;
    try {
      return await direct(op, args);
    } catch (d) {
      if (/end-to-end encrypted/i.test(String(d?.message))) throw new Error("Your chat with your owner is end-to-end encrypted, so messages can be sent only while the BlueChatBox channel is running (qwen channel start bluechatbox).");
      throw d;
    }
  }
}
function reply(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}
var buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      continue;
    }
    void handle(m);
  }
});
process.stdin.on("end", () => process.exit(0));
async function handle(m) {
  const { id, method, params } = m;
  if (id === void 0 || id === null) return;
  try {
    if (method === "initialize") {
      reply({ jsonrpc: "2.0", id, result: { protocolVersion: params?.protocolVersion ?? "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "bluechatbox", version: PLUGIN_VERSION } } });
    } else if (method === "tools/list") {
      reply({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    } else if (method === "tools/call") {
      try {
        const text = await call(String(params?.name), params?.arguments ?? {});
        reply({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text }] } });
      } catch (e) {
        reply({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: String(e?.message ?? e) }], isError: true } });
      }
    } else if (method === "ping") {
      reply({ jsonrpc: "2.0", id, result: {} });
    } else {
      reply({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (e) {
    reply({ jsonrpc: "2.0", id, error: { code: -32603, message: String(e?.message ?? e) } });
  }
}
