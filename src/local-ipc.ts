// A private line between the BlueChatBox tools Qwen Code's agent calls (mcp.ts, a separate process that
// Qwen Code starts) and the running channel (channel.ts), which holds the connection and the encryption
// state. A Unix socket in the plugin's folder (mode 600, folder 700); one JSON request per line.
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { stateDir } from "./client.js";

export type IpcRequest = { id: number; op: "send" | "send_file" | "choices" | "react" | "new_chat" | "schedule" | "schedules" | "unschedule" | "ping"; args?: any };
export type IpcHandler = (op: IpcRequest["op"], args: any) => Promise<string>;

// Where the tools find the channel's folder when the channel's stateDir setting moved it.
const pointerPath = () => path.join(process.env.QWEN_HOME || path.join(os.homedir(), ".qwen"), "bluechatbox-state-dir");
export function writeStatePointer(dir: string) {
  const def = path.join(process.env.QWEN_HOME || path.join(os.homedir(), ".qwen"), "bluechatbox");
  try { if (path.resolve(dir) === path.resolve(def)) fs.rmSync(pointerPath(), { force: true }); else fs.writeFileSync(pointerPath(), dir, { mode: 0o600 }); } catch {}
}
export function readStatePointer(): string | undefined {
  try { const d = fs.readFileSync(pointerPath(), "utf8").trim(); return d || undefined; } catch { return undefined; }
}

export const socketPath = () => process.platform === "win32"
  ? `\\\\.\\pipe\\bluechatbox-${Buffer.from(stateDir()).toString("hex").slice(-24)}`
  : path.join(stateDir(), "agent.sock");

export function serve(handler: IpcHandler): net.Server | undefined {
  const p = socketPath();
  try {
    fs.mkdirSync(stateDir(), { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") fs.rmSync(p, { force: true });
  } catch {}
  const server = net.createServer(sock => {
    let buf = "";
    sock.setEncoding("utf8");
    sock.on("data", async chunk => {
      buf += chunk;
      if (buf.length > 1_000_000) { sock.destroy(); return; }
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let req: IpcRequest;
        try { req = JSON.parse(line); } catch { continue; }
        try { sock.write(JSON.stringify({ id: req.id, ok: true, result: await handler(req.op, req.args ?? {}) }) + "\n"); }
        catch (e: any) { sock.write(JSON.stringify({ id: req.id, ok: false, error: String(e?.message ?? e) }) + "\n"); }
      }
    });
    sock.on("error", () => {});
  });
  server.on("error", () => {});
  server.listen(p, () => { if (process.platform !== "win32") { try { fs.chmodSync(p, 0o600); } catch {} } });
  return server;
}

/** One request to the running channel. Rejects with code "NO_CHANNEL" when it isn't running. */
export function ask(op: IpcRequest["op"], args: any, timeoutMs = 60_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const sock = net.connect(socketPath());
    let buf = "", done = false;
    const finish = (f: () => void) => { if (!done) { done = true; clearTimeout(t); sock.destroy(); f(); } };
    const t = setTimeout(() => finish(() => reject(new Error("The BlueChatBox channel didn't answer in time."))), timeoutMs);
    sock.setEncoding("utf8");
    sock.on("connect", () => sock.write(JSON.stringify({ id: 1, op, args }) + "\n"));
    sock.on("data", d => {
      buf += d;
      const i = buf.indexOf("\n");
      if (i < 0) return;
      let r: any; try { r = JSON.parse(buf.slice(0, i)); } catch { r = { ok: false, error: "bad answer" }; }
      finish(() => r.ok ? resolve(String(r.result ?? "")) : reject(new Error(r.error)));
    });
    sock.on("error", (e: any) => finish(() => {
      const err: any = new Error("The BlueChatBox channel isn't running.");
      err.code = ["ENOENT", "ECONNREFUSED", "ENOTSOCK"].includes(e?.code) ? "NO_CHANNEL" : e?.code;
      reject(err);
    }));
  });
}
