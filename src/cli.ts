#!/usr/bin/env node
// The plugin's own commands (Qwen Code channel plugins can't add subcommands to `qwen channel`):
//   npx github:bluechatbox/qwen-bluechatbox [setup | status | disconnect | accept-off]
// Without a word it sets everything up: the extension, the agent, the channel, and starts it.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { accountRemoved, BcbClient, clearCreds, confirmRemoved, forgetAgent, loadCreds, refusedSignIn, removedAgent, stateDir } from "./client.js";
import { acceptOffLocally } from "./e2e.js";
import { connectAgent } from "./setup.js";

const REPO = "https://github.com/bluechatbox/qwen-bluechatbox";
const AGAIN = "npx github:bluechatbox/qwen-bluechatbox";

/** Runs one of Qwen Code's own commands: in this terminal (it asks its own questions there), or only to read what it says. */
function qwen(args: string[], show = false): { ok: boolean; out: string; missing: boolean } {
  const r = spawnSync("qwen", args, { encoding: "utf8", stdio: show ? "inherit" : ["ignore", "pipe", "pipe"], shell: process.platform === "win32" });
  return { ok: r.status === 0, out: `${r.stdout ?? ""}${r.stderr ?? ""}`, missing: (r.error as any)?.code === "ENOENT" };
}

/** Makes sure Qwen Code has this extension. Qwen Code shows what it can do and asks before installing it. */
function haveExtension(): boolean {
  const list = qwen(["extensions", "list"]);
  if (list.missing) { console.log(`Qwen Code isn't installed on this computer (there's no \`qwen\` command). Install it first, then run:\n  ${AGAIN}`); return false; }
  if (/\bbluechatbox\b/i.test(list.out)) return true;
  console.log("Adding BlueChatBox to Qwen Code...");
  if (qwen(["extensions", "install", REPO], true).ok) return true;
  console.log(`\nThe extension wasn't installed. To try again, run:\n  ${AGAIN}`);
  return false;
}

/** The last step: offers to start the channel here, never unasked. */
async function start(name: string, ask: (q: string) => Promise<string>): Promise<boolean> {
  const running = /\brunning\b/i.test(qwen(["channel", "status"]).out.replace(/no channel service is running\.?/i, ""));
  if (running) {
    console.log(`\nOne step left: Qwen Code's channels are already running. Stop them where they run (Ctrl+C, or \`qwen channel stop\`) and run:\n  qwen channel start\n"${name}" then says hello in BlueChatBox.`);
    return false;
  }
  if (process.stdin.isTTY && process.stdout.isTTY && /^(y|yes|)$/i.test((await ask(`\nStart it now? "${name}" answers while this window is open. [Y/n] `)).trim())) return true;
  console.log(`\nOne step left:\n  qwen channel start bluechatbox\n"${name}" then says hello in BlueChatBox, and answers while that runs.`);
  return false;
}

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
  const cmd = (process.argv[2] ?? "setup").toLowerCase();
  if (cmd === "setup" || cmd === "connect") {
    if (!haveExtension()) { process.exitCode = 1; return; }
    let existing = loadCreds();
    if (existing && await accountRemoved(existing)) {
      console.log(`"${existing.agentName}" was removed in BlueChatBox. Connecting a new agent.`);
      forgetAgent(existing); existing = null;
    }
    if (existing?.ownerChatId && !existing.hello) {
      console.log(`Already connected as "${existing.agentName}" (owner ${existing.ownerName ?? existing.ownerUserId}). To connect a new one, run first: ${AGAIN} disconnect`);
      console.log(addChannelSetting(process.cwd()));
      return;
    }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    let go = false;
    try {
      let cr = existing?.ownerChatId ? existing : null;   // approved earlier, but never started: only that is left
      if (!cr) {
        const name = (await rl.question("Name for your agent on BlueChatBox [Qwen Code]: ")).trim() || "Qwen Code";
        const owner = (await rl.question("Your BlueChatBox username or email (leave empty if you don't have an account yet): ")).trim();
        console.log("");
        cr = await connectAgent({
          name, owner: owner || undefined, say: l => console.log(l),
          confirm: async who => /^y(es)?$/i.test((await rl.question(`\nApproved by ${who}. Is this you? [y/N] `)).trim()),
        });
        console.log(`\nConnected to ${cr.ownerName}.`);
      }
      console.log(addChannelSetting(process.cwd()));
      go = await start(cr.agentName, q => rl.question(q));
    } finally { rl.close(); }
    if (go && !qwen(["channel", "start", "bluechatbox"], true).ok) process.exitCode = 1;
    return;
  }
  if (cmd === "status") {
    const cr = loadCreds();
    if (!cr?.ownerChatId) { const gone = removedAgent(); console.log(`${gone ? `"${gone}" was removed in BlueChatBox. ` : ""}Not connected. Run: ${AGAIN}`); return; }
    console.log(`Connected as "${cr.agentName}", owner ${cr.ownerName ?? cr.ownerUserId}. State in ${stateDir()}.`);
    try { const w: any = await new BcbClient(cr).call("whoami"); console.log(`BlueChatBox accepts the sign-in (${w?.name ?? cr.agentName}).`); }
    catch (e: any) {
      process.exitCode = 1;
      if (await confirmRemoved(cr, e)) { console.log(`This agent was removed in BlueChatBox. To connect again, run: ${AGAIN}`); return; }
      console.log(`BlueChatBox didn't accept the sign-in: ${String(e?.message ?? e).slice(0, 200)}`);
      if (refusedSignIn(e)) console.log("If you removed this agent in BlueChatBox, run: " + AGAIN + " disconnect, and then: " + AGAIN);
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
  console.log(`Usage: ${AGAIN} [setup | status | disconnect | accept-off]`);
  process.exitCode = 2;
}

main().catch(e => { console.error(String(e?.message ?? e)); process.exit(1); });
