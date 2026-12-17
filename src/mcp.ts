// BlueChatBox tools for Qwen Code's agent: a small MCP server (stdio) that the extension declares, so
// Qwen Code starts it with every session. The tools go through the running BlueChatBox channel, which
// holds the connection and the encryption keys. Without the channel (Qwen Code used in the terminal),
// messages and files go straight to BlueChatBox, unless the chat is end-to-end encrypted.
import { BcbClient, loadCreds, PLUGIN_VERSION, setStateDir } from "./client.js";
import { ask, readStatePointer } from "./local-ipc.js";
import { readLocalFile } from "./media.js";
import { splitText, bcbBullets } from "./text.js";

setStateDir(process.env.BLUECHATBOX_STATE_DIR || readStatePointer());

const TOOLS = [
  {
    name: "bluechatbox_send",
    description: "Send your owner a message in the BlueChatBox app on their phone, right now. Use it when they asked to be told when something finishes, or for a short progress note during a long job. Don't use it for your reply to a message that came from BlueChatBox: that reply is sent for you.",
    inputSchema: { type: "object", properties: { text: { type: "string", description: "The message (plain text, up to a few paragraphs)." } }, required: ["text"] },
  },
  {
    name: "bluechatbox_send_file",
    description: "Send a file or image from this computer to your owner in BlueChatBox (up to 10 MB). Give its path; add a short caption if useful.",
    inputSchema: { type: "object", properties: {
      path: { type: "string", description: "Path of the file, absolute or relative to the working folder." },
      caption: { type: "string", description: "Optional short caption." },
    }, required: ["path"] },
  },
  {
    name: "bluechatbox_choices",
    description: "When replying in BlueChatBox with a question that has a few clear answers, call this first to show them as tap buttons under your reply (2 to 6 short answers). Then ask the question in your reply as usual. A tap sends that answer back as your owner's next message.",
    inputSchema: { type: "object", properties: { choices: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 6, description: "The answers, a few words each." } }, required: ["choices"] },
  },
  {
    name: "bluechatbox_react",
    description: "React with one emoji (like 👍 or ❤️) to your owner's latest BlueChatBox message, instead of or as well as replying.",
    inputSchema: { type: "object", properties: { emoji: { type: "string", description: "One emoji." } }, required: ["emoji"] },
  },
];

async function direct(op: string, args: any): Promise<string> {
  const cr = loadCreds();
  if (!cr?.ownerChatId) throw new Error("BlueChatBox isn't connected on this computer yet. Your owner can connect it with the BlueChatBox extension's setup command.");
  const c = new BcbClient(cr);
  if (op === "send") {
    for (const part of splitText(bcbBullets(String(args.text ?? "")))) await c.call("send_message", { chat_id: cr.ownerChatId, content: part });
    return "Sent to your owner in BlueChatBox.";
  }
  if (op === "send_file") {
    const f = readLocalFile(String(args.path), process.cwd());
    await c.call("send_file", { chat_id: cr.ownerChatId, data_base64: f.data, filename: f.filename, ...(f.mime ? { mime_type: f.mime } : {}), ...(args.caption ? { caption: String(args.caption) } : {}) });
    return `Sent ${f.filename} to your owner in BlueChatBox.`;
  }
  throw new Error("This works only while the BlueChatBox channel is running (qwen channel start bluechatbox).");
}

async function call(name: string, args: any): Promise<string> {
  const op = ({ bluechatbox_send: "send", bluechatbox_send_file: "send_file", bluechatbox_choices: "choices", bluechatbox_react: "react" } as Record<string, any>)[name];
  if (!op) throw new Error(`Unknown tool ${name}`);
  if (op === "send_file" && args?.path) args = { ...args, cwd: process.cwd() };
  try { return await ask(op, args); }
  catch (e: any) {
    if (e?.code !== "NO_CHANNEL") throw e;
    try { return await direct(op, args); }
    catch (d: any) {
      if (/end-to-end encrypted/i.test(String(d?.message))) throw new Error("Your chat with your owner is end-to-end encrypted, so messages can be sent only while the BlueChatBox channel is running (qwen channel start bluechatbox).");
      throw d;
    }
  }
}

function reply(msg: any) { process.stdout.write(JSON.stringify(msg) + "\n"); }

let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", chunk => {
  buf += chunk;
  let i: number;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let m: any; try { m = JSON.parse(line); } catch { continue; }
    void handle(m);
  }
});
process.stdin.on("end", () => process.exit(0));

async function handle(m: any) {
  const { id, method, params } = m;
  if (id === undefined || id === null) return;   // a notification
  try {
    if (method === "initialize") {
      reply({ jsonrpc: "2.0", id, result: { protocolVersion: params?.protocolVersion ?? "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "bluechatbox", version: PLUGIN_VERSION } } });
    } else if (method === "tools/list") {
      reply({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    } else if (method === "tools/call") {
      try {
        const text = await call(String(params?.name), params?.arguments ?? {});
        reply({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text }] } });
      } catch (e: any) {
        reply({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: String(e?.message ?? e) }], isError: true } });
      }
    } else if (method === "ping") {
      reply({ jsonrpc: "2.0", id, result: {} });
    } else {
      reply({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (e: any) {
    reply({ jsonrpc: "2.0", id, error: { code: -32603, message: String(e?.message ?? e) } });
  }
}
