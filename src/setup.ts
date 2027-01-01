// Connecting a new agent: sign up on BlueChatBox, wait for the owner to approve it, open their chat.
import qr from "qrcode-terminal";
import { BcbClient, clearCreds, clearRemovedAgent, greeting, saveCreds, signup, type Creds } from "./client.js";

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export type ConnectOptions = {
  name: string;
  owner?: string;                                  // BlueChatBox username or email
  say: (line: string) => void;
  confirm?: (ownerName: string) => Promise<boolean>; // "Approved by X. Is this you?"
  waitMinutes?: number;
};

export async function connectAgent(o: ConnectOptions): Promise<Creds> {
  if (!o.confirm && !o.owner) {
    throw new Error("BlueChatBox isn't connected yet. Run: npx github:bluechatbox/qwen-bluechatbox");
  }
  const cr = await signup(o.name, undefined, o.owner || undefined);
  saveCreds(cr); clearRemovedAgent();
  const link = cr.claimUri ?? `https://bluechatbox.com/settings?claim=${cr.claimCode}`;
  if (o.owner) {
    o.say(`Approve "${cr.agentName}" from the notification in the BlueChatBox app (or the request at the top of Chats).`);
    o.say(`If nothing arrives within a minute, open this link (it works only for your account): ${link}`);
  } else {
    o.say(`Open this link on your phone or computer, sign in to BlueChatBox, and approve "${cr.agentName}":`);
    o.say(`  ${link}`);
    // The link as a code to scan with a phone, where there's someone to scan it.
    if (process.stdout.isTTY && o.confirm) qr.generate(link, { small: true }, (code: string) => o.say(code));
    o.say("Keep the link private: whoever claims it controls this agent.");
  }
  const bcb = new BcbClient(cr);
  let owner: any = null;
  const tries = Math.ceil(((o.waitMinutes ?? 15) * 60) / 5);
  for (let i = 0; i < tries && !owner; i++) {
    try { const w: any = await bcb.call("whoami"); if (w?.claimed && w?.owner?.user_id) owner = w.owner; } catch {}
    if (!owner) await sleep(5000);
  }
  if (!owner) { clearCreds(); throw new Error("Timed out waiting for approval in BlueChatBox. Run the setup again."); }
  if (o.confirm && !(await o.confirm(owner.name))) {
    clearCreds();
    throw new Error("Not confirmed. The sign-in was deleted and this agent isn't connected.");
  }
  cr.ownerUserId = owner.user_id; cr.ownerName = owner.name;
  const dm: any = await bcb.call("open_owner_dm");
  cr.ownerChatId = dm?.chat_id ?? dm?.id ?? (typeof dm === "string" ? dm : undefined);
  if (!cr.ownerChatId) throw new Error("BlueChatBox didn't open the chat with your account.");
  // A new chat, read from its beginning: what the owner writes before the first start is answered, not skipped.
  cr.cursors = { [cr.ownerChatId]: 0 };
  // Said by the channel once it runs (channel.ts), so nobody answers a hello before the agent can.
  cr.hello = greeting(dm, "while_running", "Hi! I'm your Qwen Code agent, now connected to BlueChatBox. I answer here while `qwen channel start bluechatbox` is running on your computer.");
  saveCreds(cr);
  return cr;
}
