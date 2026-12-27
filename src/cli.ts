// The plugin's own commands (Qwen Code channel plugins can't add subcommands to `qwen channel`):
//   node ~/.qwen/extensions/bluechatbox/dist/cli.js setup | status | disconnect | accept-off
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { accountRemoved, BcbClient, clearCreds, confirmRemoved, forgetAgent, loadCreds, refusedSignIn, removedAgent, stateDir } from "./client.js";
import { acceptOffLocally } from "./e2e.js";
import { connectAgent } from "./setup.js";

const settingsPath = () => path.join(process.env.QWEN_HOME || path.join(os.homedir(), ".qwen"), "settings.json");

/** Adds a "bluechatbox" channel to ~/.qwen/settings.json (working in this folder), unless one is there. */
function addChannelSetting(cwd: string): string {
  const p = settingsPath();
  let s: any = {};
  if (fs.existsSync(p)) {
    try { s = JSON.parse(fs.readFileSync(p, "utf8")); }
    catch { return `Couldn't read ${p} (it may contain comments). Add this under "channels" yourself:\n  "bluechatbox": { "type": "bluechatbox", "cwd": ${JSON.stringify(cwd)} }`; }
  }
  s.channels ??= {};
  if (s.channels.bluechatbox) return `${p} already has a "bluechatbox" channel; left it as it is.`;
  s.channels.bluechatbox = { type: "bluechatbox", cwd };
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(s, null, 2) + "\n");
  return `Added a "bluechatbox" channel to ${p}. Qwen Code works in ${cwd} for it; change "cwd" there to use another folder.`;
}

async function main() {
  const cmd = (process.argv[2] ?? "status").toLowerCase();
  if (cmd === "setup" || cmd === "connect") {
    let existing = loadCreds();
    if (existing && await accountRemoved(existing)) {
      console.log(`"${existing.agentName}" was removed in BlueChatBox. Connecting a new agent.`);
      forgetAgent(existing); existing = null;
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
        name, owner: owner || undefined, say: l => console.log(l),
        confirm: async who => /^y(es)?$/i.test((await rl.question(`\nApproved by ${who}. Is this you? [y/N] `)).trim()),
      });
      console.log(`\nConnected to ${cr.ownerName}.`);
      console.log(addChannelSetting(process.cwd()));
      console.log("\nNow run:  qwen channel start bluechatbox\nand message your agent in BlueChatBox while it runs.");
    } finally { rl.close(); }
    return;
  }
  if (cmd === "status") {
    const cr = loadCreds();
    if (!cr?.ownerChatId) { const gone = removedAgent(); console.log(`${gone ? `"${gone}" was removed in BlueChatBox. ` : ""}Not connected. Run: node ${process.argv[1]} setup`); return; }
    console.log(`Connected as "${cr.agentName}", owner ${cr.ownerName ?? cr.ownerUserId}. State in ${stateDir()}.`);
    try { const w: any = await new BcbClient(cr).call("whoami"); console.log(`BlueChatBox accepts the sign-in (${w?.name ?? cr.agentName}).`); }
    catch (e: any) {
      process.exitCode = 1;
      if (await confirmRemoved(cr, e)) { console.log(`This agent was removed in BlueChatBox. To connect again, run: node ${process.argv[1]} setup`); return; }
      console.log(`BlueChatBox didn't accept the sign-in: ${String(e?.message ?? e).slice(0, 200)}`);
      if (refusedSignIn(e)) console.log("If you removed this agent in BlueChatBox, run \"disconnect\", then \"setup\".");
    }
    return;
  }
  if (cmd === "disconnect") {
    const cr = loadCreds();
    if (!cr) { console.log("Not connected."); return; }
    clearCreds();
    console.log(`Forgot "${cr.agentName}" on this computer. To delete the agent itself, use Settings → AI Agents in BlueChatBox.`);
    return;
  }
  if (cmd === "accept-off") {
    // When BlueChatBox says encryption is off but your app couldn't send its signed confirmation.
    acceptOffLocally();
    console.log("Done. If BlueChatBox shows encryption as off for this agent, the plugin sends unencrypted again from its next check.");
    return;
  }
  console.log("Usage: cli.js setup | status | disconnect | accept-off");
  process.exitCode = 2;
}

main().catch(e => { console.error(String(e?.message ?? e)); process.exit(1); });
