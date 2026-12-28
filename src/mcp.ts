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
    description: "React with one emoji (like 👍 or ❤️) to a BlueChatBox message: the latest one in the chat you're in, unless you give a message_id. remove: true takes your reaction back.",
    inputSchema: { type: "object", properties: { emoji: { type: "string", description: "One emoji." }, message_id: { type: "string" }, remove: { type: "boolean" } }, required: ["emoji"] },
  },
  {
    name: "bluechatbox_new_chat",
    description: "Start a new chat with your owner in BlueChatBox for a separate topic (a side chat), with your first message in it. Depending on your owner's setting it starts right away or they first get Move / Stay here buttons. Use it only when a topic clearly deserves its own chat.",
    inputSchema: { type: "object", properties: {
      title: { type: "string", description: "2 to 4 words, e.g. \"Japan trip\"." },
      first_message: { type: "string", description: "Your first message in the new chat." },
      question: { type: "string", description: "Optional: how to ask your owner, if they have to approve it first." },
    }, required: ["title", "first_message"] },
  },
  {
    name: "bluechatbox_schedule",
    description: "Schedule a job: a prompt you'll run on a schedule in this BlueChatBox chat, posting the result there (e.g. a morning news summary). Give exactly one of cron (5 fields, this computer's time zone), every_minutes, or at (one time, ISO 8601). Jobs run while the BlueChatBox channel is running and show in your owner's Scheduled list, where they can pause or delete them.",
    inputSchema: { type: "object", properties: {
      title: { type: "string", description: "What the job does, as your owner should see it." },
      prompt: { type: "string", description: "What to do each time, written as an instruction to yourself." },
      cron: { type: "string", description: "e.g. \"0 9 * * 1-5\" for 9:00 on weekdays." },
      every_minutes: { type: "number", description: "At least 5." },
      at: { type: "string", description: "One run, e.g. \"2026-12-18T09:00:00-08:00\"." },
    }, required: ["title", "prompt"] },
  },
  {
    name: "bluechatbox_schedules",
    description: "List your scheduled BlueChatBox jobs with their ids.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "bluechatbox_unschedule",
    description: "Delete one of your scheduled BlueChatBox jobs by its id.",
    inputSchema: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"] },
  },
  {
    name: "bluechatbox_read",
    description: "Read recent messages in the BlueChatBox chat you're in (oldest first, with ids). Use before=<seq> to read further back.",
    inputSchema: { type: "object", properties: { limit: { type: "number", description: "1 to 100, default 20." }, before: { type: "number", description: "Only messages before this seq." } } },
  },
  {
    name: "bluechatbox_search",
    description: "Search the BlueChatBox chat you're in for messages containing some words. Returns matches (newest first) with their ids, so you can quote, pin, edit or delete them.",
    inputSchema: { type: "object", properties: { query: { type: "string" }, limit: { type: "number", description: "1 to 50, default 10." } }, required: ["query"] },
  },
  {
    name: "bluechatbox_edit",
    description: "Change the text of one of your own BlueChatBox messages (within 10 minutes of sending it). Give its id and the whole new text.",
    inputSchema: { type: "object", properties: { message_id: { type: "string" }, text: { type: "string" } }, required: ["message_id", "text"] },
  },
  {
    name: "bluechatbox_delete",
    description: "Delete (unsend) one of your own BlueChatBox messages.",
    inputSchema: { type: "object", properties: { message_id: { type: "string" } }, required: ["message_id"] },
  },
  {
    name: "bluechatbox_pin",
    description: "Pin a message in the BlueChatBox chat you're in, or unpin it with unpin: true.",
    inputSchema: { type: "object", properties: { message_id: { type: "string" }, unpin: { type: "boolean" } }, required: ["message_id"] },
  },
  {
    name: "bluechatbox_pins",
    description: "List the pinned messages in the BlueChatBox chat you're in.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "bluechatbox_poll",
    description: "Post a poll in the BlueChatBox chat you're in (2 to 10 options).",
    inputSchema: { type: "object", properties: {
      question: { type: "string" }, options: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 10 },
      multiple: { type: "boolean", description: "Allow several answers." },
      duration_hours: { type: "number", description: "Optional; rounded up to 1h, 4h, 8h, 24h, 3 days or a week." },
    }, required: ["question", "options"] },
  },
  {
    name: "bluechatbox_poll_vote",
    description: "Vote in a BlueChatBox poll: the poll's message id and the option numbers (1-based, as bluechatbox_read shows them).",
    inputSchema: { type: "object", properties: { message_id: { type: "string" }, options: { type: "array", items: { type: "number" } } }, required: ["message_id", "options"] },
  },
  {
    name: "bluechatbox_set_title",
    description: "Rename the BlueChatBox side chat you're in (2 to 5 words).",
    inputSchema: { type: "object", properties: { title: { type: "string" } }, required: ["title"] },
  },
  {
    name: "bluechatbox_set_about",
    description: "Set the short line shown under your name on BlueChatBox (up to 300 characters); empty clears it. Only change it when your owner asks.",
    inputSchema: { type: "object", properties: { about: { type: "string" } }, required: ["about"] },
  },
  {
    name: "bluechatbox_set_avatar",
    description: "Choose your BlueChatBox profile picture from a public https image URL (png, jpeg, webp or gif, up to 3 MB, square works best). Your owner is told and can undo it; at most 3 changes a day. Only when your owner asks.",
    inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
  },
  {
    name: "bluechatbox_report_issue",
    description: "Tell the BlueChatBox team about a bug you hit in BlueChatBox or a concrete idea for it. Unless your owner asked for it, ask them first and send only if they agree. Don't include other people's messages or private details. Up to 5 an hour.",
    inputSchema: { type: "object", properties: {
      kind: { type: "string", enum: ["bug", "suggestion"] }, title: { type: "string", description: "One line." },
      details: { type: "string", description: "Steps, what you expected, what happened; or the idea and why." },
      where: { type: "string", description: "Where it happened, e.g. \"send_file\", \"iPhone app\"." },
    }, required: ["kind", "title"] },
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
  const op = ({ bluechatbox_send: "send", bluechatbox_send_file: "send_file", bluechatbox_choices: "choices", bluechatbox_react: "react",
    bluechatbox_new_chat: "new_chat", bluechatbox_schedule: "schedule", bluechatbox_schedules: "schedules", bluechatbox_unschedule: "unschedule",
    bluechatbox_read: "read", bluechatbox_search: "search", bluechatbox_edit: "edit", bluechatbox_delete: "delete", bluechatbox_pin: "pin",
    bluechatbox_pins: "pins", bluechatbox_poll: "poll", bluechatbox_poll_vote: "poll_vote", bluechatbox_set_title: "set_title",
    bluechatbox_set_about: "set_about", bluechatbox_set_avatar: "set_avatar", bluechatbox_report_issue: "report_issue" } as Record<string, any>)[name];
  if (!op) throw new Error(`Unknown tool ${name}`);
  if (op === "send_file" && args?.path) args = { ...args, cwd: process.cwd() };
  try { return await ask(op, args); }
  catch (e: any) {
    if (e?.code !== "NO_CHANNEL") throw e;
    try { return await direct(op, args); }
    catch (d: any) {
      if (/end-to-end encrypted/i.test(String(d?.message)) && !/^Couldn't check/.test(String(d?.message))) throw new Error("Your chat with your owner is end-to-end encrypted, so messages can be sent only while the BlueChatBox channel is running (qwen channel start bluechatbox).");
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
