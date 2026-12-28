import { createRequire as __bcbCreateRequire } from 'node:module'; const require = __bcbCreateRequire(import.meta.url);
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/client.ts
import fs2 from "node:fs";
import os from "node:os";
import path2 from "node:path";

// src/e2e.ts
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";

// src/safe-fetch.ts
var safe_fetch_exports = {};
__export(safe_fetch_exports, {
  SsrFBlockedError: () => SsrFBlockedError,
  fetchWithSsrFGuard: () => fetchWithSsrFGuard,
  isBlockedAddress: () => isBlockedAddress
});
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import { Readable } from "node:stream";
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
function isBlockedAddress(address) {
  const fam = net.isIP(address);
  if (fam === 4) return blocked.check(address, "ipv4");
  if (fam !== 6) return true;
  const lower = address.toLowerCase();
  const m = lower.match(/^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
  if (m) return blocked.check(m[1], "ipv4");
  const hex = lower.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const n = parseInt(hex[1], 16) << 16 | parseInt(hex[2], 16);
    return blocked.check([n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255].join("."), "ipv4");
  }
  if (lower.startsWith("::ffff:") || lower.startsWith("64:ff9b:")) return true;
  return blocked.check(address, "ipv6");
}
var SsrFBlockedError = class extends Error {
  name = "SsrFBlockedError";
};
function checkLink(u) {
  if (u.protocol !== "https:") throw new SsrFBlockedError("Only https links can be fetched");
  if (u.username || u.password) throw new SsrFBlockedError("Links with a user name or password can't be fetched");
  if (u.port && u.port !== "443") throw new SsrFBlockedError("Only links on the standard https port can be fetched");
}
var lookup = (host, opts, cb) => {
  dns.lookup(host, { ...opts, all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs?.length || addrs.some((a) => isBlockedAddress(a.address))) {
      return cb(Object.assign(new SsrFBlockedError(`Blocked link to a private or internal address (${host})`), { code: "EBLOCKED" }));
    }
    if (opts?.all) cb(null, addrs);
    else cb(null, addrs[0].address, addrs[0].family);
  });
};
function getOnce(u, signal) {
  return new Promise((resolve, reject) => {
    const req2 = https.get(u, { lookup, signal, headers: { "user-agent": "qwen-bluechatbox", accept: "*/*" } }, resolve);
    req2.on("error", reject);
  });
}
async function fetchWithSsrFGuard(p) {
  const signal = AbortSignal.any([AbortSignal.timeout(p.timeoutMs ?? 6e4), ...p.signal ? [p.signal] : []]);
  let u = new URL(p.url);
  for (let hop = 0; ; hop++) {
    checkLink(u);
    if (net.isIP(u.hostname.replace(/^\[|\]$/g, "")) && isBlockedAddress(u.hostname.replace(/^\[|\]$/g, ""))) {
      throw new SsrFBlockedError(`Blocked link to a private or internal address (${u.hostname})`);
    }
    const res = await getOnce(u, signal);
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.resume();
      if (hop >= (p.maxRedirects ?? 0)) throw new SsrFBlockedError("Too many redirects, or a redirect where none is allowed");
      u = new URL(res.headers.location, u);
      continue;
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(res.headers)) if (v !== void 0) headers.set(k, Array.isArray(v) ? v.join(", ") : String(v));
    const empty = status === 204 || status === 205 || status === 304;
    if (empty) res.resume();
    const response = new Response(empty ? null : Readable.toWeb(res), { status: status || 500, headers });
    return { response, finalUrl: u.toString(), release: async () => {
      res.destroy();
    } };
  }
}

// src/e2e.ts
var req = createRequire(import.meta.url);
var core;
var mls = () => core ??= req("../mls/bcb_mls.js");
var stateDir2 = () => path.join(stateDir(), "e2e");
var enc = new TextEncoder();
var dec = new TextDecoder();
var b64 = (u) => Buffer.from(u).toString("base64");
var unb64 = (s) => new Uint8Array(Buffer.from(s, "base64"));
var gid = (main) => enc.encode(main);
var keyOf = (id, msg) => `${id}:${crypto.createHash("sha256").update(msg).digest("base64url").slice(0, 16)}`;
var PLACEHOLDER = "\u{1F512} Encrypted message";
var MAX_PLAIN = 5e3;
var MAX_FILE = 20 * 1024 * 1024;
var fileLinks = /* @__PURE__ */ new Map();
var linkFor = (chat, a) => `https://bluechatbox.com/e2e-file/${chat}/${a.id}`;
function imageSize(b) {
  try {
    if (b.length > 24 && b.readUInt32BE(0) === 2303741511) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (b.length > 10 && b.toString("ascii", 0, 3) === "GIF") return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
    if (b.length > 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
      const f = b.toString("ascii", 12, 16);
      if (f === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
      if (f === "VP8 ") return { width: b.readUInt16LE(26) & 16383, height: b.readUInt16LE(28) & 16383 };
      if (f === "VP8L") {
        const v = b.readUInt32LE(21);
        return { width: 1 + (v & 16383), height: 1 + (v >> 14 & 16383) };
      }
    }
    if (b[0] === 255 && b[1] === 216) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 255) {
          i++;
          continue;
        }
        const m = b[i + 1], len = b.readUInt16BE(i + 2);
        if (m >= 192 && m <= 207 && m !== 196 && m !== 200 && m !== 204) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
        i += 2 + len;
      }
    }
  } catch {
  }
  return {};
}
function sniff(b) {
  if (b.length > 4 && b.readUInt32BE(0) === 2303741511) return "image/png";
  if (b[0] === 255 && b[1] === 216) return "image/jpeg";
  if (b.toString("ascii", 0, 3) === "GIF") return "image/gif";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (b.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  return void 0;
}
var kindOf = (mime) => mime.startsWith("image/") && mime !== "image/svg+xml" ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "voice" : "file";
async function readBounded(res, limit) {
  const tooLarge = () => Object.assign(new Error("too large"), { tooLarge: true });
  const len = Number(res.headers.get("content-length") || 0);
  if (len > limit) {
    try {
      await res.body?.cancel();
    } catch {
    }
    throw tooLarge();
  }
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      try {
        await reader.cancel();
      } catch {
      }
      throw tooLarge();
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}
var net2 = { guard: safe_fetch_exports };
async function guardedGet(url, limit, opts) {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("Only https links can be fetched");
  if (u.username || u.password) throw new Error("Links with a user name or password can't be fetched");
  if (u.port && u.port !== "443") throw new Error("Only links on the standard https port can be fetched");
  const { response, release } = await net2.guard.fetchWithSsrFGuard({
    url: u.toString(),
    requireHttps: true,
    maxRedirects: opts.redirects,
    timeoutMs: 6e4,
    signal: opts.signal,
    auditContext: "bluechatbox-e2e-file"
  });
  try {
    if (!response.ok) {
      try {
        await response.body?.cancel();
      } catch {
      }
      throw new Error(opts.failed(response.status));
    }
    const bytes = await readBounded(response, limit);
    return { bytes, mime: response.headers.get("content-type")?.split(";")[0].trim() ?? "" };
  } finally {
    try {
      await release();
    } catch {
    }
  }
}
var SENDS = /* @__PURE__ */ new Set(["send_message", "create_poll", "send_file", "edit_message", "new_chat", "set_chat_title", "report_scheduled_jobs", "report_commands"]);
function writeSecret(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true, mode: 448 });
  const tmp = `${p}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data, { mode: 384 });
  fs.renameSync(tmp, p);
}
var inRun = new AsyncLocalStorage();
var ACCEPT_OFF = "accept-off";
var HELD = "BlueChatBox says end-to-end encryption was turned off for this chat, but this computer hasn't received your signed confirmation, so nothing was sent unencrypted. Turn encryption off again from an up-to-date BlueChatBox app, or run: node ~/.qwen/extensions/bluechatbox/dist/cli.js accept-off";
var HeldError = class extends Error {
  constructor() {
    super(HELD);
  }
};
function readSaved() {
  try {
    return JSON.parse(fs.readFileSync(path.join(stateDir2(), "state.json"), "utf8"));
  } catch {
    return null;
  }
}
function savedOn(chat) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(stateDir2(), "state.json"), "utf8"))?.on?.[chat];
    return typeof v === "boolean" ? v : void 0;
  } catch {
    return void 0;
  }
}
var lockFile = () => path.join(stateDir2(), "lock");
function dropLock() {
  try {
    if (fs.readFileSync(lockFile(), "utf8") === String(process.pid)) fs.rmSync(lockFile());
  } catch {
  }
}
function takeLock() {
  const p = lockFile();
  fs.mkdirSync(stateDir2(), { recursive: true, mode: 448 });
  for (let i = 0; i < 2; i++) {
    try {
      fs.writeFileSync(p, String(process.pid), { flag: "wx", mode: 384 });
      process.once("exit", dropLock);
      return true;
    } catch {
      let pid = 0;
      try {
        pid = Number(fs.readFileSync(p, "utf8")) || 0;
      } catch {
      }
      if (pid === process.pid) return true;
      let alive = false;
      try {
        if (pid) {
          process.kill(pid, 0);
          alive = true;
        }
      } catch {
      }
      if (alive) return false;
      try {
        fs.rmSync(p);
      } catch {
      }
    }
  }
  return false;
}
function userIdFromToken(token) {
  const part = token.split(".")[1] ?? "";
  const sub = JSON.parse(Buffer.from(part, "base64url").toString("utf8"))?.sub;
  if (!sub) throw new Error("no user id in the access token");
  return String(sub);
}
var E2e = class _E2e {
  constructor(c, creds, log = {}) {
    this.c = c;
    this.creds = creds;
    this.log = log;
  }
  st;
  device = null;
  plain = /* @__PURE__ */ new Map();
  plainDirty = false;
  lostDevice;
  chain = Promise.resolve();
  states = /* @__PURE__ */ new Map();
  sentChat = /* @__PURE__ */ new Map();
  // our encrypted messages: id -> chat (for edits)
  synced = /* @__PURE__ */ new Map();
  lastRegister = 0;
  knownOn = /* @__PURE__ */ new Map();
  // last confirmed on/off per chat (also saved in state.json)
  lastOn;
  active = false;
  outside = false;
  // only guards sends, never encrypts (see guardedCall)
  stopped = false;
  onChange;
  onDevicesAdded;
  /** Call once when the channel starts. Turns encryption handling on if the owner's account has
   *  the feature; registers this install as a device so the owner can switch encryption on. */
  async start(signal) {
    hooks.call = (client, tool, args, sig) => this.call(client, tool, args, sig);
    hooks.e2eFile = (url, max, sig) => this.fileFor(url, max, sig);
    if (!this.creds.ownerChatId) return;
    if (await this.tryStart(signal) === "ready") return;
    (async () => {
      while (!signal?.aborted && !this.active && !this.stopped) {
        await new Promise((r) => setTimeout(r, this.retryMs));
        if (signal?.aborted || this.stopped) break;
        if (await this.tryStart(signal) === "ready") {
          try {
            this.onReady?.();
          } catch {
          }
        }
      }
    })();
  }
  retryMs = 6e4;
  onReady;
  async tryStart(signal) {
    let s;
    try {
      s = await this.state(this.creds.ownerChatId, true);
    } catch (e) {
      this.log.warn?.(`bluechatbox e2e: ${e?.message ?? e}`);
      return "later";
    }
    if (!s.available) return "later";
    if (!takeLock()) {
      this.log.warn?.("bluechatbox e2e: another Qwen Code process holds the encryption state; encrypted chats can't be sent to from this one");
      return "later";
    }
    try {
      await this.run(async () => {
        await this.load();
        await this.register();
        if (s.on && s.group_chat_id) await this.sync(s.group_chat_id, true, true);
      });
    } catch (e) {
      this.log.warn?.(`bluechatbox e2e: setup failed, trying again soon: ${e?.message ?? e}`);
      return "later";
    }
    this.active = true;
    this.log.info?.(`bluechatbox: end-to-end encryption ready (${s.on ? "on" : "off"} for your chat)`);
    this.tick(signal);
    return "ready";
  }
  tick(signal) {
    (async () => {
      let ticks = 0;
      while (!signal?.aborted && !this.stopped) {
        await new Promise((r) => setTimeout(r, 6e4));
        if (signal?.aborted || this.stopped) break;
        ticks++;
        try {
          const now = await this.state(this.creds.ownerChatId, true);
          await this.run(async () => {
            if (ticks % 10 === 0) await this.register();
            if (now.on && !now.held && now.group_chat_id) await this.sync(now.group_chat_id, true, true);
          });
        } catch (e) {
          this.log.warn?.(`bluechatbox e2e: ${e?.message ?? e}`);
        }
      }
    })();
  }
  /** The channel stops: save, let go of the state, and stop encrypting here. The guard stays, so sends to
   *  an encrypted chat keep being refused (notReady). */
  async release() {
    this.stopped = true;
    if (!this.active) return;
    this.active = false;
    await this.chain.catch(() => {
    });
    this.device = null;
    dropLock();
  }
  // ---- re-sending after the owner switches encryption on or off --------------------------------
  // On every switch the server marks the pair; the plugin then re-sends what's still live (its job
  // list and the cards of running tasks) in the new mode, and clears the mark (resync_done).
  /** Chats whose owner switched encryption since we last re-sent: [{chat_id, on, since}]. */
  async resyncPending() {
    const r = await this.e2e("resync_pending");
    return Array.isArray(r?.chats) ? r.chats : Array.isArray(r) ? r : [];
  }
  /** Fresh state for the pair and, when encryption is on, the new group joined. False while we
   *  aren't in the new group yet (the owner's app adds us); the caller tries again later. */
  async prepareResync() {
    this.states.clear();
    const s = await this.state(this.creds.ownerChatId, true);
    if (!s.on) return true;
    if (!s.group_chat_id) return false;
    return this.run(async () => {
      await this.load();
      return this.sync(s.group_chat_id, true, true);
    });
  }
  async resyncDone(chatId, since) {
    const r = await this.e2e("resync_done", { chat_id: chatId, ...since ? { since } : {} });
    return !!r?.cleared;
  }
  /** The chat of a message we sent, so a later edit can be encrypted even if the post went out plain. */
  noteChat(messageId, chatId) {
    if (messageId && chatId) this.sentChat.set(messageId, chatId);
  }
  // ---- state ---------------------------------------------------------------------------------
  /** Serialises everything that touches the MLS state, and saves it after each step. */
  run(fn) {
    const next = this.chain.then(async () => {
      try {
        return await inRun.run(true, fn);
      } finally {
        if (this.device) this.save();
      }
    });
    this.chain = next.catch(() => {
    });
    return next;
  }
  async load() {
    if (this.device) return;
    const userId = userIdFromToken(await this.c.token());
    const dir = stateDir2();
    let st = null;
    try {
      st = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
    } catch {
    }
    let snap = null;
    try {
      snap = new Uint8Array(fs.readFileSync(path.join(dir, "mls.bin")));
    } catch {
    }
    const { Device } = mls();
    if (st && st.user_id === userId && snap) {
      this.st = st;
      this.device = Device.restore(snap);
    } else {
      const old = this.creds.e2eDevice;
      this.lostDevice = old && old !== st?.device_id ? old : st?.device_id;
      this.st = { user_id: userId, device_id: crypto.randomUUID(), joined: {} };
      this.device = new Device(enc.encode(`${userId}/${this.st.device_id}`));
      this.creds.e2eDevice = this.st.device_id;
      saveCreds(this.creds);
      try {
        fs.rmSync(path.join(dir, "plain.json"));
      } catch {
      }
    }
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(dir, "plain.json"), "utf8"));
      for (const [k, v] of Object.entries(saved)) this.plain.set(k, v);
    } catch {
    }
  }
  save() {
    const dir = stateDir2();
    writeSecret(path.join(dir, "mls.bin"), this.device.export());
    writeSecret(path.join(dir, "state.json"), JSON.stringify(this.st));
    if (this.plainDirty) {
      const rows = [...this.plain.entries()].sort((a, b) => b[1].at - a[1].at).slice(0, MAX_PLAIN);
      this.plain = new Map(rows);
      writeSecret(path.join(dir, "plain.json"), JSON.stringify(Object.fromEntries(rows)));
      this.plainDirty = false;
    }
  }
  keep(key, p) {
    this.plain.set(key, p);
    this.plainDirty = true;
  }
  e2e(action, args = {}) {
    return this.c.callRaw("e2e", { action, ...args });
  }
  async state(chatId, fresh = false) {
    const hit = this.states.get(chatId);
    if (hit && !fresh && Date.now() - hit.at < 3e4) return hit.s;
    const s = await this.guardOff(chatId, await this.e2e("state", { chat_id: chatId }));
    this.states.set(chatId, { at: Date.now(), s });
    this.knownOn.set(chatId, !!s.on);
    if (this.st && (this.st.on ??= {})[chatId] !== !!s.on) {
      this.st.on[chatId] = !!s.on;
      if (this.device) void this.run(async () => {
      });
    }
    if (chatId === this.creds.ownerChatId && this.lastOn !== void 0 && this.lastOn !== s.on) {
      try {
        this.onChange?.(s.on);
      } catch {
      }
    }
    if (chatId === this.creds.ownerChatId) this.lastOn = s.on;
    return s;
  }
  /** This install keeps at least 5 unused key packages on the server (tops up to 20). */
  async register() {
    if (this.lostDevice) {
      try {
        await this.e2e("forget_device", { device_id: this.lostDevice });
      } catch {
      }
      this.lostDevice = void 0;
    }
    const r = await this.e2e("devices", { user_id: this.st.user_id });
    const unused = (r?.devices ?? []).find((x) => x.device_id === this.st.device_id)?.unused ?? 0;
    this.lastRegister = Date.now();
    if (unused >= 5) return;
    const packages = Array.from({ length: 20 - unused }, () => b64(this.device.keyPackage()));
    await this.e2e("publish_key_packages", {
      device_id: this.st.device_id,
      platform: "other",
      label: `Qwen Code on ${{ darwin: "Mac", win32: "Windows", linux: "Linux" }[process.platform] ?? "a computer"}`,
      packages,
      ...unused === 0 ? { last_resort: b64(this.device.keyPackage()) } : {}
    });
  }
  // ---- group ---------------------------------------------------------------------------------
  /** Brings the group up to date: joins from a waiting welcome and applies the commits we missed.
   *  False if we're not in it yet (the owner's app lets this install in). */
  async sync(main, on, force = false) {
    const d = this.device, g = gid(main), now = Date.now();
    const st = await this.state(main).catch(() => null);
    if (st) {
      const gen = Number(st.generation ?? 0);
      this.st.gen ??= {};
      if ((this.st.gen[main] ?? 0) !== gen) {
        if (d.hasGroup(g)) {
          d.deleteGroup(g);
          this.log.info?.("bluechatbox e2e: encryption was restarted; joining the new group");
        }
        delete this.st.joined[main];
        this.synced.delete(main);
        this.st.gen[main] = gen;
      }
    }
    const last = this.synced.get(main) ?? { commits: 0, roster: 0 };
    for (let attempt = 0; ; attempt++) {
      if (!await this.joinOrCreate(main, on)) return false;
      if (force || attempt || now - last.commits > 3e3) {
        if (!await this.applyCommits(main)) {
          if (attempt) return false;
          continue;
        }
        last.commits = now;
      }
      break;
    }
    const size = d.members(g).length, before = this.groupSize.get(main);
    this.groupSize.set(main, size);
    if ((on || st?.on) && before !== void 0 && size > before) {
      try {
        this.onDevicesAdded?.();
      } catch {
      }
    }
    this.synced.set(main, last);
    return true;
  }
  // ---- only the owner turns encryption off ------------------------------------------------------
  // The server says whether a pair is encrypted, but a server that could just say "off" could read the
  // agent's next messages. So once this install has seen a pair encrypted, "off" counts only with the
  // owner's notice: an MLS message from one of their devices, in the pair's group, saying this
  // generation is turned off. Without it the pair is still treated as encrypted (held), and since the
  // server no longer takes encrypted posts, nothing is sent at all.
  groupSize = /* @__PURE__ */ new Map();
  // members last seen per group (to notice new devices)
  heldLogged = /* @__PURE__ */ new Set();
  badNotices = /* @__PURE__ */ new Set();
  needOf(main) {
    const st = this.st ?? readSaved();
    const n = st?.need?.[main];
    if (typeof n === "number") return n;
    return st?.on?.[main] === true ? Number(st?.gen?.[main] ?? 0) : void 0;
  }
  async guardOff(chatId, s) {
    if (!s?.group_chat_id && chatId !== this.creds.ownerChatId && !this.isPairChat(chatId)) return s;
    const main = String(s?.group_chat_id ?? this.creds.ownerChatId ?? chatId);
    if (s?.on) {
      if (this.st) {
        const gen = Number(s.generation ?? 0);
        if ((this.st.need ??= {})[main] !== gen) {
          this.st.need[main] = gen;
          if (this.device) void this.run(async () => {
          });
        }
      }
      this.heldLogged.delete(main);
      return s;
    }
    const need = this.needOf(main);
    if (need === void 0) return s;
    let ok = false;
    if (this.st && this.device) {
      try {
        ok = inRun.getStore() ? await this.acceptOff(main, need, s) : await this.run(() => this.acceptOff(main, need, s));
      } catch {
        ok = false;
      }
    }
    if (ok) {
      this.heldLogged.delete(main);
      return s;
    }
    if (!this.heldLogged.has(main)) {
      this.heldLogged.add(main);
      this.log.warn?.("bluechatbox e2e: the server says encryption was turned off, but there's no signed confirmation from the owner's device; nothing will be sent unencrypted. Turn it off again from an up-to-date BlueChatBox app, or run: node ~/.qwen/extensions/bluechatbox/dist/cli.js accept-off");
    }
    return { ...s, on: true, held: true };
  }
  /** True once the pair may go back to plain: the owner's notice checks out, or the local command was run. */
  async acceptOff(main, need, s) {
    const done = (how) => {
      delete this.st.need?.[main];
      (this.st.on ??= {})[main] = false;
      this.log.info?.(`bluechatbox e2e: encryption turned off (${how})`);
      return true;
    };
    const marker = path.join(stateDir2(), ACCEPT_OFF);
    if (fs.existsSync(marker)) {
      try {
        fs.unlinkSync(marker);
      } catch {
      }
      return done("accepted on this computer");
    }
    const n = s?.off_notice;
    if (!n?.msg || Number(n.generation ?? NaN) !== need) return false;
    const key = crypto.createHash("sha256").update(n.msg).digest("base64url");
    if (this.badNotices.has(key)) return false;
    const d = this.device, g = gid(main);
    if (!d.hasGroup(g) || Number(this.st.gen?.[main] ?? 0) !== need) return false;
    if (Number(n.epoch ?? 0) > Number(d.epoch(g))) await this.applyCommits(main);
    let ok = false;
    try {
      const got = d.process(g, unb64(n.msg));
      const body = got.kind === "app" && got.plaintext ? JSON.parse(dec.decode(got.plaintext)) : null;
      ok = !!body && body.chat_id === main && Number(body.e2e_off?.generation ?? NaN) === need;
    } catch {
      ok = false;
    }
    if (!ok) {
      this.badNotices.add(key);
      return false;
    }
    return done("signed by the owner's device");
  }
  /** In the group: already, or joined from a waiting welcome. */
  async joinOrCreate(main, on) {
    const d = this.device, g = gid(main);
    if (!d.hasGroup(g)) {
      const r = await this.e2e("welcomes", { device_id: this.st.device_id });
      for (const w of Array.isArray(r) ? r : r?.welcomes ?? []) {
        if (w.group_chat_id !== main) continue;
        try {
          d.join(unb64(w.welcome));
          this.st.joined[main] = w.epoch + 1;
        } catch {
        }
        try {
          await this.e2e("ack_welcome", { id: w.id });
        } catch {
        }
      }
    }
    return d.hasGroup(g);
  }
  /** A group we created ourselves that another member's group won over (both started it at once,
   *  right after the owner switched encryption on): drop ours. True if dropped. */
  dropOwnGroup(main) {
    const d = this.device, g = gid(main);
    const freshOwn = this.st.joined[main] === 0 && d.hasGroup(g) && Number(d.epoch(g)) === 0;
    if (!this.st.created?.[main] && !freshOwn) return false;
    if (d.hasGroup(g)) d.deleteGroup(g);
    delete this.st.created?.[main];
    delete this.st.joined[main];
    this.log.info?.("bluechatbox e2e: the owner's app started the encrypted chat at the same time; joining theirs");
    return true;
  }
  /** Commits we missed, in order. False if our own group turned out not to be the real one (it was
   *  dropped; the caller joins from the welcome). */
  async applyCommits(main) {
    const d = this.device, g = gid(main);
    for (; ; ) {
      const r = await this.e2e("commits_since", { chat_id: main, from_epoch: Number(d.epoch(g)) });
      const commits = Array.isArray(r) ? r : r?.commits ?? [];
      if (!commits.length) return true;
      for (const c of commits) {
        if (c.epoch !== Number(d.epoch(g))) continue;
        try {
          d.process(g, unb64(c.commit));
        } catch (e) {
          if (this.dropOwnGroup(main)) return false;
          throw e;
        }
        delete this.st.created?.[main];
      }
      if (commits.length < 500) return true;
    }
  }
  // ---- messages ------------------------------------------------------------------------------
  async encrypt(chatId, body) {
    const s = await this.state(chatId);
    if (!s.on || !s.group_chat_id) throw new Error("This chat isn't encrypted");
    const main = s.group_chat_id;
    return this.run(async () => {
      await this.load();
      if (!await this.sync(main, true)) throw new Error("This agent hasn't been added to the encrypted chat yet: open the chat in BlueChatBox so your app can add it, then try again.");
      const g = gid(main);
      const epoch = Number(this.device.epoch(g));
      const msg = b64(this.device.encrypt(g, enc.encode(JSON.stringify({ chat_id: chatId, ...body }))));
      return { epoch, msg };
    });
  }
  /** Every message object in a tool result that carries e2e gets its text back. */
  async decryptResult(r, chatHint) {
    const items = [];
    const walk = (x, chat) => {
      if (Array.isArray(x)) {
        for (const y of x) walk(y, chat);
        return;
      }
      if (!x || typeof x !== "object") return;
      const here = typeof x.chat_id === "string" ? x.chat_id : chat;
      if ((x.id || x.message_id) && typeof x.e2e?.msg === "string") {
        if (here) items.push({ o: x, chat: here });
        return;
      }
      for (const k of Object.keys(x)) walk(x[k], here);
    };
    walk(r, chatHint);
    if (!items.length) return;
    const need = [];
    for (const it of items) {
      const p = this.plain.get(keyOf(String(it.o.id ?? it.o.message_id), it.o.e2e.msg));
      if (p) this.show(it.o, p, it.chat);
      else need.push(it);
    }
    if (!need.length) return;
    need.sort((a, b) => (a.o.seq ?? 0) - (b.o.seq ?? 0));
    const byMain = /* @__PURE__ */ new Map();
    for (const it of need) {
      const s = await this.state(it.chat).catch(() => null);
      if (!s?.group_chat_id) {
        this.show(it.o, { chat_id: it.chat, text: null, failed: "unreadable", at: Date.now() }, it.chat);
        continue;
      }
      byMain.set(s.group_chat_id, [...byMain.get(s.group_chat_id) ?? [], it]);
    }
    await this.run(async () => {
      await this.load();
      for (const [main, list] of byMain) {
        let hiccup = false;
        const inGroup = await this.sync(main, false).catch(() => {
          hiccup = true;
          return false;
        });
        const g = gid(main);
        for (const { o, chat } of list) {
          const id = String(o.id ?? o.message_id), key = keyOf(id, o.e2e.msg);
          const known = this.plain.get(key);
          if (known) {
            this.show(o, known, chat);
            continue;
          }
          let p;
          try {
            if (!inGroup) throw new Error("not in group");
            if (Number(o.e2e.epoch) > Number(this.device.epoch(g))) await this.sync(main, false, true).catch((e) => {
              hiccup = true;
              throw e;
            });
            const got = this.device.process(g, unb64(o.e2e.msg));
            if (got.kind !== "app" || !got.plaintext) throw new Error(got.kind);
            const body = JSON.parse(dec.decode(got.plaintext));
            if (body.chat_id !== chat) throw new Error("wrong chat");
            const files = Array.isArray(o.e2e_files) ? o.e2e_files.map(String) : [];
            let atts = Array.isArray(body.attachments) ? body.attachments.filter((a) => a && files.includes(String(a.id)) && a.key && a.nonce && a.sha256) : [];
            if (!atts.length) {
              for (const [k, v] of this.plain) if (k.startsWith(`${id}:`) && v.chat_id === chat && v.attachments?.length) {
                atts = v.attachments;
                break;
              }
            }
            const extra = {};
            for (const k of ["location", "meeting_point", "contact"]) if (body[k] !== void 0) extra[k] = body[k];
            if (body.poll && Array.isArray(body.poll.options) && (!o.poll_e2e || Number(o.poll_e2e.options) === body.poll.options.length)) {
              extra.poll = { ...body.poll, ...o.poll_e2e?.multiple !== void 0 ? { multiple: !!o.poll_e2e.multiple } : {}, ...o.poll_e2e?.ends_at ? { ends_at: o.poll_e2e.ends_at } : {} };
            }
            p = {
              chat_id: chat,
              text: String(body.text ?? ""),
              reply_to: body.reply_to ?? null,
              ...body.buttons ? { buttons: body.buttons } : {},
              ...atts.length ? { attachments: atts } : {},
              ...Object.keys(extra).length ? { extra } : {},
              at: Date.now(),
              in: true
            };
          } catch {
            const joined = this.st.joined[main];
            p = { chat_id: chat, text: null, at: Date.now(), failed: joined === void 0 || Number(o.e2e.epoch) < joined ? "before_device" : "unreadable" };
            if (hiccup) {
              p.failed = "unreadable";
              this.show(o, p, chat);
              continue;
            }
          }
          this.keep(key, p);
          this.show(o, p, chat);
        }
      }
    });
  }
  show(o, p, chat) {
    if (p.chat_id !== chat) p = { chat_id: chat, text: null, failed: "unreadable", at: Date.now() };
    o.content = p.text ?? (p.failed === "before_device" ? "\u{1F512} Sent before this agent was added to the encrypted chat" : PLACEHOLDER);
    for (const a of p.attachments ?? []) {
      const url = linkFor(p.chat_id, a);
      fileLinks.set(url, { chat: p.chat_id, a, mid: String(o.id ?? o.message_id ?? "") });
      const frag = a.width && a.height ? `#w=${a.width}&h=${a.height}` : "";
      const token = a.kind === "image" ? `![image](${url}${frag})` : `[file:${String(a.name ?? "file").replace(/[\]|]/g, "_")}|${Number(a.size ?? 0)}|${a.mime ?? ""}](${url}${frag})`;
      o.content = o.content ? `${o.content}
${token}` : token;
    }
    o.reply_to = p.reply_to ?? null;
    delete o.reply_to_id;
    if (o.payload && typeof o.payload === "object") delete o.payload.reply_to;
    if (p.buttons) o.buttons = p.buttons;
    else delete o.buttons;
    for (const k of ["location", "meeting_point", "contact", "poll"]) {
      if (p.extra?.[k] !== void 0) o[k] = p.extra[k];
      else delete o[k];
    }
    delete o.text;
    o.e2e_plain = p.text !== null;
    this.shown.add(o);
    if (p.text !== null) this.opened.add(o);
    if (p.own) this.ownRows.add(o);
    else this.ownRows.delete(o);
    if (p.in && !p.own && p.text !== null) this.inRows.add(o);
    else this.inRows.delete(o);
  }
  opened = /* @__PURE__ */ new WeakSet();
  ownRows = /* @__PURE__ */ new WeakSet();
  inRows = /* @__PURE__ */ new WeakSet();
  // rows decrypted here from someone else's message  // rows whose text is this agent's own (from its sent copy)   // rows whose content was decrypted here
  shown = /* @__PURE__ */ new WeakSet();
  // …or replaced by our own "can't read this" line
  /** An owner action (pause a scheduled job, stop a task, delete a chat…) that the owner's device sent
   *  encrypted in the pair's group. Returns the action when it is genuine, current and new; otherwise null.
   *  Checked: it decrypts as a message of this pair's group, names this pair, carries the current encryption
   *  generation, was made in the last 24 hours, and its id hasn't been carried out before (ids are kept on disk). */
  async openAction(blob) {
    const owner = this.creds.ownerChatId;
    if (!owner || !this.active || typeof blob?.msg !== "string") return null;
    const s = await this.state(owner).catch(() => null);
    const main = s?.group_chat_id;
    if (!s?.on || !main) return null;
    return this.run(async () => {
      await this.load();
      try {
        if (!await this.sync(main, false)) return null;
        const g = gid(main);
        if (Number(blob.epoch) > Number(this.device.epoch(g))) await this.sync(main, false, true);
        const got = this.device.process(g, unb64(blob.msg));
        if (got.kind !== "app" || !got.plaintext) return null;
        const body = JSON.parse(dec.decode(got.plaintext));
        const a = body?.action, now = Date.now();
        if (body?.chat_id !== main || !a || typeof a !== "object" || typeof a.kind !== "string") return null;
        if (typeof body.gen !== "number" || body.gen !== Number(s.generation ?? 0)) return null;
        if (typeof body.id !== "string" || !body.id || typeof body.at !== "number") return null;
        if (body.at < now - 864e5 || body.at > now + 6e5) return null;
        const seen = this.st.acts ??= {};
        for (const [k, v] of Object.entries(seen)) if (now - Number(v) > 1728e5) delete seen[k];
        if (seen[body.id]) return null;
        seen[body.id] = now;
        return a;
      } catch {
        return null;
      }
    });
  }
  /** Whether this row's text is this agent's own message (from the copy it kept when sending). */
  isOwn(m) {
    return !!m && typeof m === "object" && this.ownRows.has(m);
  }
  /** Whether this row's content was decrypted from the group. */
  wasOpened(m) {
    return !!m && typeof m === "object" && this.opened.has(m);
  }
  /** Whether a message in the owner's chats may be acted on. In an encrypted pair only a message that was
   *  decrypted from the group counts (or our own "can't read this" line in its place): a plain row there is
   *  the server's word, not the owner's, whenever it was written. */
  async inboundOk(m) {
    if (!m || typeof m !== "object" || !this.creds.ownerChatId) return true;
    if (this.ownRows.has(m)) return false;
    if (this.opened.has(m)) return this.inRows.has(m);
    if (this.shown.has(m)) return true;
    if (!await this.pairOn()) return true;
    return !await this.pairOn(true);
  }
  async sendEncrypted(c, args, signal) {
    const body = { text: String(args.content ?? ""), reply_to: args.reply_to ?? null };
    if (args.buttons?.length) body.buttons = args.buttons;
    if (args.task) body.task = args.task;
    const e = await this.encrypt(args.chat_id, body);
    const out = { chat_id: args.chat_id, e2e: { ...e, ...args.buttons?.length ? { buttons_meta: { count: args.buttons.length } } : {} } };
    for (const k of ["reply_to", "agent_name", "streaming"]) if (args[k] !== void 0) out[k] = args[k];
    const r = await c.callRaw("send_message", out, signal);
    const id = r?.message?.id ?? r?.message_id ?? r?.id;
    if (id) {
      this.sentChat.set(String(id), args.chat_id);
      await this.run(async () => {
        this.keep(keyOf(String(id), e.msg), { chat_id: args.chat_id, text: String(args.content ?? ""), reply_to: args.reply_to ?? null, at: Date.now(), own: true });
      });
    }
    return r;
  }
  async editEncrypted(c, chatId, args, signal) {
    const body = { text: String(args.content ?? "") };
    if (args.task) body.task = args.task;
    const e = await this.encrypt(chatId, body);
    const out = { message_id: args.message_id, e2e: e };
    for (const k of ["streaming", "streaming_done"]) if (args[k] !== void 0) out[k] = args[k];
    const r = await c.callRaw("edit_message", out, signal);
    await this.run(async () => {
      let attachments;
      for (const [k, v] of this.plain) if (k.startsWith(`${args.message_id}:`) && v.attachments?.length) {
        attachments = v.attachments;
        break;
      }
      this.keep(keyOf(String(args.message_id), e.msg), { chat_id: chatId, text: String(args.content ?? ""), ...attachments ? { attachments } : {}, at: Date.now(), own: true });
    });
    return r;
  }
  /** The decrypted bytes behind a stand-in file link; null for any other link. */
  async fileFor(url, maxBytes, signal) {
    const hit = fileLinks.get(url.split("#")[0]);
    if (!hit) return null;
    const { chat, a, mid } = hit;
    if ((a.size ?? 0) > maxBytes) throw Object.assign(new Error("too large"), { tooLarge: true });
    const r = a.view_once && mid ? await this.e2e("open_view_once", { message_id: mid }) : await this.e2e("file_url", { chat_id: chat, file_id: a.id });
    const { bytes: enc2 } = await guardedGet(String(r?.url ?? r), maxBytes + 16, { signal, redirects: 0, failed: (st) => `download ${st}` });
    if (crypto.createHash("sha256").update(enc2).digest("base64") !== a.sha256.replace(/\s+/g, "")) throw new Error("checksum mismatch");
    const d = crypto.createDecipheriv("aes-256-gcm", Buffer.from(a.key, "base64"), Buffer.from(a.nonce, "base64"));
    d.setAuthTag(enc2.subarray(enc2.length - 16));
    const bytes = Buffer.concat([d.update(enc2.subarray(0, enc2.length - 16)), d.final()]);
    return { bytes, mime: a.mime, name: a.name };
  }
  /** send_file to an encrypted chat: encrypt the file here, upload it, then send the message that carries its key. */
  async sendFileEncrypted(c, args, signal) {
    let bytes, name = String(args.filename ?? ""), mime = String(args.mime_type ?? "");
    if (args.data_base64) {
      bytes = Buffer.from(String(args.data_base64).replace(/^data:[^,]*,/, ""), "base64");
    } else {
      const u = new URL(String(args.url));
      if (u.protocol !== "https:") throw new Error("Only https links can be sent");
      const got = await guardedGet(u.toString(), MAX_FILE - 16, { signal, redirects: 3, failed: (st) => `Couldn't download the file (${st})` });
      bytes = got.bytes;
      if (!mime) mime = got.mime;
      if (!name) name = decodeURIComponent(u.pathname.split("/").pop() ?? "") || "file";
    }
    if (!bytes.length) throw new Error("The file is empty");
    if (bytes.length > MAX_FILE - 16) throw new Error(`File is ${(bytes.length / 1048576).toFixed(1)} MB; encrypted chats take up to 20 MB per file`);
    mime = sniff(bytes) ?? (mime || "application/octet-stream");
    const key = crypto.randomBytes(32), nonce = crypto.randomBytes(12);
    const ci = crypto.createCipheriv("aes-256-gcm", key, nonce);
    const sealed = Buffer.concat([ci.update(bytes), ci.final(), ci.getAuthTag()]);
    const up = await this.e2e("upload_file", { chat_id: args.chat_id, data_base64: sealed.toString("base64") });
    const id = String(up?.file_id ?? "");
    if (!id) throw new Error("Upload failed");
    const kind = kindOf(mime);
    const att = {
      id,
      kind,
      name: name || (kind === "image" ? "image" : "file"),
      mime,
      size: bytes.length,
      key: key.toString("base64"),
      nonce: nonce.toString("base64"),
      sha256: crypto.createHash("sha256").update(sealed).digest("base64"),
      ...kind === "image" ? imageSize(bytes) : {}
    };
    const text = String(args.caption ?? "");
    const e = await this.encrypt(args.chat_id, { text, reply_to: null, attachments: [att] });
    const r = await c.callRaw("send_message", { chat_id: args.chat_id, e2e: { ...e, files: [id] }, ...args.agent_name ? { agent_name: args.agent_name } : {} }, signal);
    const mid = r?.message?.id ?? r?.message_id ?? r?.id;
    if (mid) await this.run(async () => {
      this.keep(keyOf(String(mid), e.msg), { chat_id: args.chat_id, text, attachments: [att], at: Date.now(), own: true });
    });
    return r;
  }
  // ---- titles (side chats and scheduled jobs) --------------------------------------------------
  // Bound to the pair: the body's chat_id is the main chat. Kept by the SHA-256 of msg, since lists
  // with the same encrypted titles are read again and again.
  async encTitle(body, forChat) {
    const main = this.creds.ownerChatId;
    const bind = forChat ? { for: forChat, field: "title", gen: Number((await this.state(main)).generation ?? 0), rev: Math.max(Date.now(), (this.st?.revs?.[`${forChat}:title`] ?? 0) + 1) } : void 0;
    const e = await this.encrypt(main, { ...body, ...bind ?? {} });
    await this.run(async () => {
      this.keep(`t:${crypto.createHash("sha256").update(e.msg).digest("base64url")}`, { chat_id: main, text: String(body.title ?? ""), at: Date.now(), ...bind ? { bind } : {} });
    });
    return e;
  }
  /** Encrypted side-chat titles and descriptions in a result (title_e2e / description_e2e) are opened in
   *  place: the plain text goes into title / description. */
  /** Titles and Instructions (chats and chat events). While the pair is encrypted, only the encrypted
   *  field counts: a plain title or description beside it, or instead of it, is dropped, so the server
   *  can't put words in the owner's mouth (a side chat's Instructions reach the agent as the owner's). */
  async decryptTitles(r, whole = false, dest) {
    const FIELDS = ["title", "description"];
    const items = [];
    const walk = (x) => {
      if (Array.isArray(x)) {
        for (const y of x) walk(y);
        return;
      }
      if (!x || typeof x !== "object") return;
      if (typeof x.title_e2e?.msg === "string") items.push({ o: x, field: "title", blob: x.title_e2e });
      if (typeof x.description_e2e?.msg === "string") items.push({ o: x, field: "description", blob: x.description_e2e });
      if (typeof x.image_e2e?.msg === "string" && typeof x.chat_id === "string") items.push({ o: x, field: "photo", blob: x.image_e2e });
      for (const k of Object.keys(x)) if (k !== "title_e2e" && k !== "description_e2e" && k !== "image_e2e") walk(x[k]);
    };
    walk(r);
    const carriers = [];
    const collect = (x) => {
      if (Array.isArray(x)) {
        for (const y of x) collect(y);
        return;
      }
      if (!x || typeof x !== "object") return;
      if (FIELDS.some((f) => typeof x[f] === "string" && x[f])) carriers.push(x);
      for (const k of Object.keys(x)) if (k !== "title_e2e" && k !== "description_e2e") collect(x[k]);
    };
    collect(whole ? r : [r?.chat_events, r?.chats]);
    const owner = this.creds.ownerChatId;
    if (!items.length && !carriers.length || !owner) return;
    const s = await this.state(owner).catch(() => null);
    const on = s ? !!s.on : (this.knownOn.get(owner) ?? this.st?.on?.[owner] ?? savedOn(owner)) === true;
    const main = s?.group_chat_id;
    const opened = /* @__PURE__ */ new Set();
    const tag = (o, f) => {
      let id = this.ids.get(o);
      if (!id) this.ids.set(o, id = ++this.idSeq);
      return `${id}:${f}`;
    };
    try {
      if (items.length) await this.run(async () => {
        await this.load();
        let synced = false;
        for (const it of items) {
          const key = `${it.field === "title" ? "t" : it.field === "photo" ? "p" : "d"}:${crypto.createHash("sha256").update(it.blob.msg).digest("base64url")}`;
          let p = this.plain.get(key);
          if (!p && main) {
            try {
              if (!synced) {
                synced = true;
                await this.sync(main, false);
              }
              const g = gid(main);
              if (Number(it.blob.epoch) > Number(this.device.epoch(g))) await this.sync(main, false, true);
              const got = this.device.process(g, unb64(it.blob.msg));
              const body = JSON.parse(dec.decode(got.plaintext));
              if (got.kind !== "app" || body.chat_id !== main) throw new Error("not this pair's");
              const bind = {};
              if (typeof body.for === "string") bind.for = body.for;
              if (typeof body.field === "string") bind.field = body.field;
              if (typeof body.gen === "number") bind.gen = body.gen;
              if (typeof body.rev === "number") bind.rev = body.rev;
              bind.seen = Number(s?.generation ?? 0);
              p = { chat_id: main, text: String(body[it.field] ?? ""), at: Date.now(), bind, ...it.field === "photo" ? { extra: { main: String(body.main ?? "") } } : {} };
            } catch {
              p = { chat_id: main, text: null, failed: "unreadable", at: Date.now() };
            }
            this.keep(key, p);
          }
          const where = dest ?? (typeof it.o.chat_id === "string" ? it.o.chat_id : void 0), genNow = Number(s?.generation ?? 0);
          const ok = !!p && p.text !== null && this.boundTo(p, it.field, where, genNow);
          if (it.field === "photo") {
            if (on && ok && where && p.text && p.bind?.seen === genNow) {
              this.keepSide(where, genNow, { p: { photo: p.text, main: String(p.extra?.main ?? "") } });
              let f = this.okFields.get(it.o);
              if (!f) this.okFields.set(it.o, f = /* @__PURE__ */ new Set());
              f.add("photo");
            }
            continue;
          }
          if (on && ok && where && it.field === "description") this.keepSide(where, genNow, { d: p.text ? { text: p.text, rev: Number(p.bind?.rev ?? 0) } : null });
          if (on) {
            it.o[it.field] = ok ? p.text : "";
            opened.add(tag(it.o, it.field));
            if (ok) {
              let f = this.okFields.get(it.o);
              if (!f) this.okFields.set(it.o, f = /* @__PURE__ */ new Set());
              f.add(it.field);
            }
          } else if (ok && !it.o[it.field]) it.o[it.field] = p.text;
        }
      });
    } finally {
      if (on) {
        for (const it of items) if (!opened.has(tag(it.o, it.field))) it.o[it.field] = "";
        for (const o of carriers) for (const f of FIELDS) if (typeof o[f] === "string" && o[f] && !opened.has(tag(o, f))) o[f] = "";
      }
    }
  }
  /** Whether an opened title or description belongs where the server put it. Inside the encrypted body the
   *  owner's app says which side chat it is for, which field, which encryption generation, and a revision.
   *  Instructions must carry all of that (they reach the agent as the owner's standing instructions): one
   *  made for another side chat, or older than one already accepted, is refused. A title is checked against
   *  whatever it carries (titles from before this format carry nothing). */
  boundTo(p, field, chat, gen) {
    const b = p.bind ?? {};
    const strict = field === "description";
    if (b.field !== void 0 ? b.field !== field : strict) return false;
    if (b.for !== void 0 ? !chat || b.for !== chat : strict) return false;
    if (b.gen !== void 0 ? b.gen !== gen : strict) return false;
    if (b.rev === void 0) return !strict;
    if (!chat) return !strict;
    const key = `${chat}:${field}`, revs = this.st.revs ??= {};
    if (b.rev < (revs[key] ?? 0)) return false;
    revs[key] = b.rev;
    return true;
  }
  keepSide(chat, gen, patch) {
    const kept = this.st.kept ??= {}, cur = { ...kept[chat] ?? { gen } };
    cur.gen = gen;
    if (patch.d !== void 0) {
      if (patch.d) cur.d = patch.d;
      else delete cur.d;
    }
    if (patch.p !== void 0) {
      if (patch.p) cur.p = patch.p;
      else delete cur.p;
    }
    if (cur.d || cur.p) kept[chat] = cur;
    else delete kept[chat];
  }
  /** After the owner's device restarts encryption (a new generation): the side chats whose Instructions or
   *  picture are still there but can't be opened in the new group, with the copy this install last decrypted
   *  and checked, encrypted again for the new group. `chats` is the list as just read. The caller sends each
   *  with restore_side_chat and then calls restored(). Nothing is restored for a side chat whose Instructions
   *  or picture the owner has removed. */
  async restorable(chats) {
    const main = this.creds.ownerChatId;
    if (!main || !this.active) return [];
    const s = await this.state(main).catch(() => null);
    if (!s?.on) return [];
    const gen = Number(s.generation ?? 0), out = [];
    for (const c of chats) {
      const chat = typeof c?.chat_id === "string" ? c.chat_id : "", k = chat ? this.st.kept?.[chat] : void 0;
      if (!k || c?.is_main || k.gen >= gen) continue;
      const item = { chat_id: chat };
      if (k.d && c.description_e2e && !this.verified(c, "description")) {
        const rev = Math.max(Date.now(), (this.st.revs?.[`${chat}:description`] ?? 0) + 1, k.d.rev + 1);
        const bind = { for: chat, field: "description", gen, rev };
        const e = await this.encrypt(main, { description: k.d.text, ...bind, restored: true });
        await this.run(async () => {
          this.keep(`d:${crypto.createHash("sha256").update(e.msg).digest("base64url")}`, { chat_id: main, text: k.d.text, at: Date.now(), bind: { ...bind, seen: gen } });
        });
        item.description_e2e = e;
      }
      if (k.p && c.image_e2e && !this.verified(c, "photo")) {
        const bind = { for: chat, field: "photo", gen, rev: Date.now() };
        const e = await this.encrypt(main, { photo: k.p.photo, main: k.p.main, ...bind, restored: true });
        await this.run(async () => {
          this.keep(`p:${crypto.createHash("sha256").update(e.msg).digest("base64url")}`, { chat_id: main, text: k.p.photo, at: Date.now(), bind: { ...bind, seen: gen }, extra: { main: k.p.main } });
        });
        item.image_e2e = e;
      }
      if (item.description_e2e || item.image_e2e) out.push(item);
    }
    return out;
  }
  /** Sends one hand-back (the server takes it only while it waits for this agent's re-send after a restart). */
  async sendRestore(item) {
    const v2 = (b) => ({ v: 2, epoch: Number(b.epoch), msg: String(b.msg) });
    await this.e2e("restore_side_chat", { chat_id: item.chat_id, ...item.description_e2e ? { description_e2e: v2(item.description_e2e) } : {}, ...item.image_e2e ? { image_e2e: v2(item.image_e2e) } : {} });
  }
  /** The newest title of a side chat that this install decrypted and checked at some point (it keeps them). */
  keptTitle(chat) {
    let best;
    for (const [k, v] of this.plain) if (k.startsWith("t:") && v.bind?.for === chat && v.text && (!best || v.at > best.at)) best = v;
    return best?.text ?? void 0;
  }
  /** A side chat's hand-back was accepted by the server: its kept copy now belongs to the current generation. */
  async restored(chat) {
    const s = await this.state(this.creds.ownerChatId).catch(() => null);
    if (!s) return;
    await this.run(async () => {
      const k = this.st.kept?.[chat];
      if (k) k.gen = Number(s.generation ?? 0);
    });
  }
  okFields = /* @__PURE__ */ new WeakMap();
  // objects whose title / description was decrypted and checked here
  /** Whether this object's title or description came out of the encryption and passed its checks here
   *  (as opposed to text the server sent, or anything fetched before encryption was set up). */
  verified(o, field) {
    return !!o && typeof o === "object" && !!this.okFields.get(o)?.has(field);
  }
  /** "on", "off", or "unknown" when the server can't be asked and this computer has never seen the pair's state. */
  async pairState() {
    const owner = this.creds.ownerChatId;
    if (!owner) return "off";
    try {
      return (await this.state(owner)).on ? "on" : "off";
    } catch {
      const v = this.knownOn.get(owner) ?? this.st?.on?.[owner] ?? savedOn(owner);
      return v === void 0 ? "unknown" : v ? "on" : "off";
    }
  }
  ids = /* @__PURE__ */ new WeakMap();
  idSeq = 0;
  /** Opens encrypted fields (title_e2e / description_e2e) of one object, e.g. a chat event's data. */
  async openFields(o, chat) {
    try {
      await this.decryptTitles(o, true, chat);
    } catch {
      for (const f of ["title", "description"]) if (typeof o?.[f] === "string") o[f] = "";
    }
  }
  /** For anything we're about to send: whether the chat is encrypted. A fresh answer if the server gives
   *  one, else the last one we had confirmed; with neither, nothing is sent (never plain on a guess). */
  async onForSend(chatId) {
    try {
      const s = await this.state(chatId, true);
      if (s.held) throw new HeldError();
      return !!s.on;
    } catch (e) {
      if (e instanceof HeldError) throw e;
      if ((this.knownOn.get(chatId) ?? this.st?.on?.[chatId]) === true) return true;
      throw new Error(`Couldn't check whether this chat is end-to-end encrypted, so nothing was sent. Try again in a moment. (${e?.message ?? e})`);
    }
  }
  /** Drop every remembered on/off (called on each switch event), so the next send asks the server. */
  forget() {
    this.states.clear();
  }
  /** Whether the pair is encrypted as far as this computer knows (a fresh answer when the server gives one;
   *  the server saying "off" without the owner's signed notice still counts as encrypted). */
  async pairOn(fresh = false) {
    const owner = this.creds.ownerChatId;
    if (!owner) return false;
    try {
      return !!(await this.state(owner, fresh)).on;
    } catch {
      return (this.knownOn.get(owner) ?? this.st?.on?.[owner] ?? savedOn(owner)) === true;
    }
  }
  /** For sends: a fresh answer every time (see onForSend); can't check → throws unless it was on. */
  async pairOnForSend() {
    if (!this.creds.ownerChatId) return false;
    return this.onForSend(this.creds.ownerChatId);
  }
  async newChatEncrypted(c, args, signal) {
    const { title, first_message, ...rest } = args;
    const out = { ...rest, title_e2e: await this.encTitle({ title: String(title ?? "") }) };
    const r = await c.callRaw("new_chat", out, signal);
    const id = String(r?.chat_id ?? "");
    if (id && first_message) {
      try {
        await this.sendEncrypted(c, { chat_id: id, content: String(first_message) }, signal);
      } catch (e) {
        this.log.warn?.(`bluechatbox e2e: first message of the new chat: ${e?.message ?? e}`);
      }
    }
    return r;
  }
  async jobsEncrypted(c, args, signal) {
    const jobs = [];
    for (const j2 of args.jobs ?? []) {
      const { title, schedule, ...rest } = j2;
      jobs.push({ ...rest, e2e: await this.encTitle({ job_id: j2.job_id, title: String(title ?? ""), schedule: schedule ?? null }) });
    }
    return c.callRaw("report_scheduled_jobs", { ...args, jobs }, signal);
  }
  /** The whole command list as one encrypted object: names of skills can say something about a person. */
  async commandsEncrypted(c, args, signal) {
    return c.callRaw("report_commands", { commands: [], e2e: await this.encTitle({ field: "commands", commands: args.commands ?? [] }) }, signal);
  }
  /** Plain first; while the pair is encrypted (or the server says so), the encrypted form. */
  async titled(c, tool, args, enc2, signal) {
    if (await this.pairOnForSend()) return enc2();
    try {
      return await c.callRaw(tool, args, signal);
    } catch (e) {
      if (!/end-to-end encrypted|must be too|encrypted/i.test(String(e?.message ?? e))) throw e;
      if (this.creds.ownerChatId) this.states.delete(this.creds.ownerChatId);
      return enc2();
    }
  }
  /** create_poll to an encrypted chat: the question and options go inside; the server sees only how many options there are. */
  async pollEncrypted(c, args, signal) {
    const options = (args.options ?? []).map(String).slice(0, 10);
    const multiple = !!args.multiple;
    const poll = { question: String(args.question ?? ""), options: options.map((t, i) => ({ id: i + 1, text: t })), multiple };
    const text = [`\u{1F4CA} ${poll.question}`, ...options.map((t) => `\u2022 ${t}`)].join("\n");
    const e = await this.encrypt(args.chat_id, { text, reply_to: null, poll });
    const r = await c.callRaw("send_message", {
      chat_id: args.chat_id,
      e2e: { ...e, poll: { options: options.length, multiple, ...args.ends_after ? { ends_after: args.ends_after } : {} } },
      ...args.agent_name ? { agent_name: args.agent_name } : {}
    }, signal);
    const mid = r?.message?.id ?? r?.message_id ?? r?.id;
    if (mid) {
      this.sentChat.set(String(mid), args.chat_id);
      await this.run(async () => {
        this.keep(keyOf(String(mid), e.msg), { chat_id: args.chat_id, text, extra: { poll }, at: Date.now(), own: true });
      });
    }
    return r;
  }
  /** Search an encrypted chat on this computer: read it back page by page (up to 1,000 messages), decrypt,
   *  and match every word of the query. Newest first, the same shape as the server's search. */
  async searchLocal(c, chat, args, signal) {
    const words = String(args?.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const limit = Math.min(Math.max(Number(args?.limit) || 10, 1), 50);
    const results = [];
    if (!words.length) return { results, searched_on_this_computer: true };
    let before;
    for (let page = 0; page < 10 && results.length < limit; page++) {
      const r = await c.callRaw("read_messages", { chat_id: chat, limit: 100, ...before ? { before_seq: before } : {} }, signal);
      const msgs = r?.messages ?? [];
      if (!msgs.length) break;
      await this.decryptResult(r, chat);
      const seqs = msgs.map((m) => Number(m.seq)).filter(Number.isFinite);
      for (const m of [...msgs].sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0))) {
        if (m.deleted || m.deleted_at) continue;
        if (!this.opened.has(m)) continue;
        const text = String(m.content ?? "").toLowerCase();
        if (words.every((w) => text.includes(w))) results.push(m);
        if (results.length >= limit) break;
      }
      if (!seqs.length || msgs.length < 100) break;
      before = Math.min(...seqs);
    }
    return { results, searched_on_this_computer: true };
  }
  /** Set by the channel: whether a chat is one of the owner's chats with this agent (the main chat or a side chat). */
  isPairChat = (chatId) => chatId === this.creds.ownerChatId;
  /** Message rows of an encrypted chat with the owner, as returned to the plugin: only rows decrypted here (or
   *  our own "can't read this" line in their place) keep their content. In history (read_messages) any other
   *  row is left out, and so is a row that names another chat than the one asked for. In the live feed
   *  (wait_for_messages) it stays, so the reader moves past it, but emptied of everything the server wrote. */
  async sealRows(tool, r, asked) {
    const rows = Array.isArray(r?.messages) ? r.messages : Array.isArray(r) ? r : void 0;
    if (!rows?.length || !this.creds.ownerChatId) return;
    const history = tool === "read_messages";
    let on;
    const keep = [];
    for (const m of rows) {
      if (!m || typeof m !== "object") {
        keep.push(m);
        continue;
      }
      const chat = typeof m.chat_id === "string" ? m.chat_id : asked;
      if (history && asked && typeof m.chat_id === "string" && m.chat_id !== asked) continue;
      if (!chat || !this.isPairChat(chat) || this.shown.has(m)) {
        keep.push(m);
        continue;
      }
      on ??= await this.pairOnForSend();
      if (!on) {
        keep.push(m);
        continue;
      }
      if (history) continue;
      for (const k of Object.keys(m)) if (!["id", "message_id", "chat_id", "seq", "created_at", "sender", "user_id", "sender_id", "is_mine", "from_self", "side_chat", "chat_kind"].includes(k)) delete m[k];
      m.content = "";
      keep.push(m);
    }
    if (Array.isArray(r?.messages)) r.messages = keep;
    else if (Array.isArray(r)) r.splice(0, r.length, ...keep);
  }
  static refused(e) {
    return /end-to-end encrypted/i.test(String(e?.message ?? e));
  }
  /** Every MCP tool call goes through here while encryption handling is active. */
  /** Before encryption is ready: anything sent to a chat that's encrypted (by the server's answer, or by
   *  the last answer saved here when the server can't say) is refused instead of going out plain. */
  async notReady(c, tool, args, signal) {
    if (!(SENDS.has(tool) || tool === "search_messages") || !this.creds.ownerChatId) {
      const r = await c.callRaw(tool, args, signal);
      const owner = this.creds.ownerChatId;
      if (owner && (tool === "wait_for_messages" || tool === "list_owner_chats") && (this.knownOn.get(owner) ?? this.st?.on?.[owner] ?? savedOn(owner)) === true) {
        const drop = (x) => {
          if (Array.isArray(x)) {
            for (const y of x) drop(y);
            return;
          }
          if (!x || typeof x !== "object") return;
          for (const f of ["title", "description"]) if (typeof x[f] === "string") x[f] = "";
          for (const k of Object.keys(x)) drop(x[k]);
        };
        drop([r?.chat_events, r?.chats]);
      }
      if (tool === "read_messages" || tool === "wait_for_messages") await this.sealRows(tool, r, args?.chat_id);
      return r;
    }
    const chat = String(args?.chat_id ?? this.creds.ownerChatId);
    let on;
    try {
      const s = await this.state(chat, true);
      if (s.held) throw new HeldError();
      on = !!s.on;
    } catch (e) {
      if (e instanceof HeldError) throw e;
      if ((this.knownOn.get(chat) ?? this.st?.on?.[chat] ?? savedOn(chat)) !== true)
        throw new Error(`Couldn't check whether this chat is end-to-end encrypted, so nothing was sent. Try again in a moment. (${e?.message ?? e})`);
      on = true;
    }
    if (on) throw new Error(this.outside ? "This chat is end-to-end encrypted, and only the running BlueChatBox channel can encrypt for it, so nothing was sent from here (qwen channel start bluechatbox)." : "This chat is end-to-end encrypted, but encryption isn't ready on this computer yet, so nothing was sent. Try again in a minute.");
    return c.callRaw(tool, args, signal);
  }
  async call(c, tool, args, signal) {
    if (!this.active) return this.notReady(c, tool, args, signal);
    if (tool === "send_message" && args?.chat_id && !args.e2e) {
      if (await this.onForSend(args.chat_id)) return this.sendEncrypted(c, args, signal);
      try {
        const r = await c.callRaw(tool, args, signal);
        this.noteChat(String(r?.message?.id ?? r?.message_id ?? r?.id ?? ""), args.chat_id);
        return r;
      } catch (e) {
        if (!_E2e.refused(e)) throw e;
        this.states.delete(args.chat_id);
        return this.sendEncrypted(c, args, signal);
      }
    }
    if (tool === "create_poll" && args?.chat_id) {
      if (await this.onForSend(args.chat_id)) return this.pollEncrypted(c, args, signal);
      try {
        return await c.callRaw(tool, args, signal);
      } catch (e) {
        if (!_E2e.refused(e)) throw e;
        this.states.delete(args.chat_id);
        return this.pollEncrypted(c, args, signal);
      }
    }
    if (tool === "send_file" && args?.chat_id) {
      if (await this.onForSend(args.chat_id)) return this.sendFileEncrypted(c, args, signal);
      try {
        return await c.callRaw(tool, args, signal);
      } catch (e) {
        if (!_E2e.refused(e)) throw e;
        this.states.delete(args.chat_id);
        return this.sendFileEncrypted(c, args, signal);
      }
    }
    if (tool === "edit_message" && args?.message_id && !args.e2e) {
      let chat = this.sentChat.get(String(args.message_id));
      if (!chat) {
        for (const [k, v] of this.plain) if (k.startsWith(`${args.message_id}:`)) {
          chat = v.chat_id;
          break;
        }
      }
      if (!chat) {
        if (await this.pairOnForSend()) throw new Error("Couldn't tell which chat this message is in while end-to-end encryption is on, so the edit wasn't sent.");
        return c.callRaw(tool, args, signal);
      }
      if (await this.onForSend(chat)) return this.editEncrypted(c, chat, args, signal);
      return c.callRaw(tool, args, signal);
    }
    if (tool === "new_chat") return this.titled(c, tool, args, () => this.newChatEncrypted(c, args, signal), signal);
    if (tool === "set_chat_title" && args?.chat_id) {
      const { title, ...rest } = args;
      return this.titled(c, tool, args, async () => c.callRaw(tool, { ...rest, title_e2e: await this.encTitle({ title: String(title ?? "") }, String(args.chat_id)) }, signal), signal);
    }
    if (tool === "report_commands") return this.titled(c, tool, args, () => this.commandsEncrypted(c, args, signal), signal);
    if (tool === "report_scheduled_jobs") return this.titled(c, tool, args, () => this.jobsEncrypted(c, args, signal), signal);
    if (tool === "search_messages") {
      const chat = String(args?.chat_id ?? this.creds.ownerChatId ?? "");
      if (chat && await this.onForSend(chat)) return this.searchLocal(c, chat, args, signal);
      return c.callRaw(tool, args, signal);
    }
    if (tool === "read_messages" || tool === "wait_for_messages" || tool === "list_owner_chats") {
      const r = await c.callRaw(tool, args, signal);
      try {
        await this.decryptResult(r, args?.chat_id);
        await this.decryptTitles(r);
      } catch (e) {
        this.log.warn?.(`bluechatbox e2e: couldn't decrypt: ${e?.message ?? e}`);
      } finally {
        if (tool !== "list_owner_chats") await this.sealRows(tool, r, args?.chat_id);
      }
      return r;
    }
    return c.callRaw(tool, args, signal);
  }
};
async function guardedCall(c, tool, args, signal) {
  const owner = c.creds.ownerChatId;
  if (!SENDS.has(tool) || !owner) return c.callRaw(tool, args, signal);
  const e = new E2e(c, c.creds), chat = String(args?.chat_id ?? owner);
  e.outside = true;
  if (chat !== owner) {
    let own;
    try {
      const r = await c.callRaw("list_owner_chats", {}, signal);
      own = new Set((r?.chats ?? []).map((x) => String(x?.chat_id)));
    } catch {
    }
    e.isPairChat = (id) => !own || id === owner || own.has(id);
  }
  return e.call(c, tool, args, signal);
}

// src/client.ts
var PLUGIN_VERSION = "0.4.10";
var hooks = {};
var dirOverride;
function setStateDir(dir) {
  dirOverride = dir ? path2.resolve(dir.replace(/^~(?=$|\/)/, os.homedir())) : void 0;
}
function stateDir() {
  if (dirOverride) return dirOverride;
  const home = process.env.QWEN_HOME || path2.join(os.homedir(), ".qwen");
  return path2.join(home, "bluechatbox");
}
var credPath = () => path2.join(stateDir(), "credentials.json");
function loadCreds() {
  try {
    return JSON.parse(fs2.readFileSync(credPath(), "utf8"));
  } catch {
    return null;
  }
}
function saveCreds(c) {
  if (removed.has(agentIdOf(c))) return;
  const p = credPath();
  fs2.mkdirSync(path2.dirname(p), { recursive: true, mode: 448 });
  fs2.writeFileSync(p, JSON.stringify(c, null, 2), { mode: 384 });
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
    return guardedCall(this, tool, args, signal);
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
import fs3 from "node:fs";
import net3 from "node:net";
import os2 from "node:os";
import path3 from "node:path";
var pointerPath = () => path3.join(process.env.QWEN_HOME || path3.join(os2.homedir(), ".qwen"), "bluechatbox-state-dir");
function readStatePointer() {
  try {
    const d = fs3.readFileSync(pointerPath(), "utf8").trim();
    return d || void 0;
  } catch {
    return void 0;
  }
}
var socketPath = () => process.platform === "win32" ? `\\\\.\\pipe\\bluechatbox-${Buffer.from(stateDir()).toString("hex").slice(-24)}` : path3.join(stateDir(), "agent.sock");
function ask(op, args, timeoutMs = 6e4) {
  return new Promise((resolve, reject) => {
    const sock = net3.connect(socketPath());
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
import fs4 from "node:fs";
import path4 from "node:path";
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
  const real = fs4.realpathSync(path4.resolve(cwd, p.replace(/^@/, "")));
  const own = (() => {
    try {
      return fs4.realpathSync(stateDir());
    } catch {
      return stateDir();
    }
  })();
  if ((real === own || real.startsWith(own + path4.sep)) && !real.startsWith(path4.join(own, "inbox") + path4.sep)) throw new Error("That file can't be sent.");
  const st = fs4.statSync(real);
  if (!st.isFile()) throw new Error(`${p} is not a file`);
  if (st.size > MAX_OUT_BYTES) throw new Error(`File is ${(st.size / 1048576).toFixed(1)} MB; BlueChatBox accepts up to 10 MB per file`);
  return { data: fs4.readFileSync(real).toString("base64"), filename: path4.basename(real), mime: MIME_BY_EXT[path4.extname(real).toLowerCase()] };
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
      if (/end-to-end encrypted/i.test(String(d?.message)) && !/^Couldn't check/.test(String(d?.message))) throw new Error("Your chat with your owner is end-to-end encrypted, so messages can be sent only while the BlueChatBox channel is running (qwen channel start bluechatbox).");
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
