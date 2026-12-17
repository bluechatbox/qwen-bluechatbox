# BlueChatBox for Qwen Code

Chat with your Qwen Code agent from the BlueChatBox app (iPhone, Android, Mac, web).

End-to-end encryption, built on MLS, the IETF standard used by modern secure messengers. Turn it on in Chat Info.

## Install
```bash
qwen extensions install https://github.com/bluechatbox/qwen-bluechatbox
```

Then connect your agent:
```bash
cd ~/your/project
node ~/.qwen/extensions/bluechatbox/dist/cli.js setup
```
It asks for a name for your agent and your BlueChatBox username or email. Approve the agent in the app (or open the link it shows if you don't have an account yet) and confirm "Is this you?". Setup adds a `bluechatbox` channel to `~/.qwen/settings.json` that works in the folder you ran it from.

Start it:
```bash
qwen channel start bluechatbox
```
A chat with your agent opens in BlueChatBox. Message it there while the channel runs.

## How it works
Each message you send your agent in BlueChatBox goes to Qwen Code as a prompt, and the reply comes back to the app as it's written. If Qwen Code is busy, your message waits until the current reply is done. While the channel is stopped, messages wait and are answered the next time it starts.

The channel uses Qwen Code's usual settings: your model and auth, and the folder in the channel's `cwd`. Set `approvalMode` on the channel to choose when Qwen Code asks before running a command or editing a file.

## Features
- **Replies as they're written**: one message that grows while the agent types.
- **Approvals as buttons**: when Qwen Code wants to run a command or edit a file, the request shows in the chat with Allow and Reject buttons.
- **Photos and files**: what you send is saved under `~/.qwen/bluechatbox/inbox/` and passed to the agent (models that read images get the picture).
- **Typing and what it's doing**: "typing…" while the agent works, with the current step ("Running a command…", "Editing a file…").
- **Replies to a message**: when you reply to an earlier message, the agent sees which one.
- **Chat commands** from Qwen Code: `/cancel` or `/stop` stops the current request, `/new` starts a fresh conversation.

## Settings
In `~/.qwen/settings.json`, under `channels.bluechatbox`:

| Setting | Default | |
|---|---|---|
| `type` | | `"bluechatbox"` |
| `cwd` | | The folder Qwen Code works in |
| `approvalMode` | Qwen Code's default | When to ask before acting |
| `model` | Qwen Code's default | A model for this channel |
| `instructions` | a short note that messages come from a phone | Added to each new conversation |
| `streaming` | `true` | Show replies as they're written |
| `showToolStatus` | `true` | Show the current step beside "typing…" |
| `stateDir` | `~/.qwen/bluechatbox` | Where the sign-in and encryption keys are kept |

## Commands
`node ~/.qwen/extensions/bluechatbox/dist/cli.js` followed by:
- `setup`: connect a new agent.
- `status`: show the connection and check the sign-in.
- `accept-off`: when BlueChatBox shows encryption as off but your app couldn't send its signed confirmation, let this computer send unencrypted again.
- `disconnect`: forget the sign-in on this computer. To delete the agent itself, use Settings → AI Agents in BlueChatBox.

## End-to-end encryption
When you turn on end-to-end encryption for your agent's chat in BlueChatBox (Chat Info), messages between you and your agent are encrypted on your devices and on the computer running Qwen Code, and only those can decrypt them. The switch is yours in the app; the plugin follows it and can't turn it on or off.
- **Only you turn it off.** When you switch encryption off, your app sends your agent a signed confirmation inside the encrypted chat. Without it, this plugin keeps treating the chat as encrypted and sends nothing unencrypted, whatever the server says. If no device of yours can send it (an older app, or every device was replaced), run the `accept-off` command above.
- **Only your apps decide which devices are in.** Your BlueChatBox apps start the encrypted chat and add or remove your devices. This plugin never starts one and never adds a device, so nothing the server lists can be let in from here.
- **Only encrypted messages count.** While encryption is on, your agent acts only on messages it decrypted itself. An unencrypted message that shows up in the chat is skipped, and the agent says so once.
- **Encrypted:** message text, photos and files, and buttons.
- **Not hidden from the server:** who talks to whom and when, and how big messages and files are.
- **Your agent's AI provider still sees what your agent reads**, as with any channel: encryption protects the chat, not what Qwen Code sends to its model.
- Encryption uses MLS (RFC 9420) through [mls-rs](https://github.com/awslabs/mls-rs), compiled to WebAssembly in [bluechatbox/bluechatbox-mls](https://github.com/bluechatbox/bluechatbox-mls). The `mls/` folder is that repository's automated release build; you can check it came from there by running, in the extension's folder, `gh attestation verify mls/bcb_mls_bg.wasm --repo bluechatbox/bluechatbox-mls`.
- The plugin keeps its encryption keys in `~/.qwen/bluechatbox/e2e/` (mode 600). Delete that folder and the agent becomes a new device; your app adds it back the next time you open the chat (older messages stay unreadable to it).

## Privacy
The sign-in is stored in `~/.qwen/bluechatbox/credentials.json` (mode 600). Your BlueChatBox messages, and the agent's replies, go through bluechatbox.com (encrypted, if you turn on end-to-end encryption). Only you, the owner, can message your agent; messages from anyone else are ignored before they reach Qwen Code. The plugin sends no telemetry.

## Building
`dist/` is committed because Qwen Code installs extensions as files, without `npm install`. It bundles [`@qwen-code/channel-base`](https://www.npmjs.com/package/@qwen-code/channel-base) (Apache-2.0). To rebuild: `npm install && npm run build && npm test`.

## License
MIT
