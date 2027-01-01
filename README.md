# BlueChatBox for Qwen Code

Chat with your Qwen Code agent from the BlueChatBox app (iPhone, Android, Mac, web).

End-to-end encryption, built on MLS, the IETF standard used by modern secure messengers. Turn it on in Chat Info.

## Install
In the folder Qwen Code should work in:
```bash
cd ~/your/project
npx github:bluechatbox/qwen-bluechatbox
```
That one command does the whole setup, and asks before each step:
1. It adds this extension to Qwen Code. Qwen Code shows what the extension can do and asks you first.
2. It asks for a name for your agent and your BlueChatBox username or email. Approve the agent in the app and confirm "Is this you?". No account yet? Scan the code with your phone, or open the link above it.
3. It adds a `bluechatbox` channel to `~/.qwen/settings.json` that works in the folder you're in.
4. It offers to start the channel. Your agent says hello in BlueChatBox once it's ready, and answers while that window is open.

To start it again later:
```bash
qwen channel start bluechatbox
```

Prefer to add the extension yourself? `qwen extensions install https://github.com/bluechatbox/qwen-bluechatbox`, then `node ~/.qwen/extensions/bluechatbox/dist/cli.js` for steps 2 to 4.

## How it works
Each message you send your agent in BlueChatBox goes to Qwen Code as a prompt, and the reply comes back to the app as it's written. If Qwen Code is busy, your message waits until the current reply is done. While the channel is stopped, messages wait and are answered the next time it starts.

Your main chat, each side chat and each group the agent is in has its own Qwen Code conversation. The channel uses Qwen Code's usual settings: your model and auth, and the folder in the channel's `cwd`.

`approvalMode` on the channel decides what happens when Qwen Code wants to run a command or change a file for you: `"yolo"` (the default) goes ahead, `"default"` shows Allow and Reject buttons, `"plan"` keeps Qwen Code read-only. Either way the plugin runs Qwen Code in its asking mode, so that in groups your OK is asked for what others request.

## Features
- **Replies as they're written**: one message that grows while the agent types.
- **Long tasks**: a reply that takes more than about 20 seconds gets a task card with the current step and a Stop button. Stop cancels the agent's run.
- **Commands and skills**: type "/" in the chat to pick one of your agent's commands or skills (in app versions that have the list).
- **Approvals as buttons**: when Qwen Code wants to run a command or edit a file, the request shows in the chat with Allow and Reject buttons.
- **Questions as buttons**: when Qwen Code asks you to pick an option, the options show as buttons. Tap one or type your own answer.
- **Photos and files** both ways. What you send is saved under `~/.qwen/bluechatbox/inbox/` and passed to the agent (models that read images get the picture). One message can hold up to 20 files and 100 MB. The agent can send you files up to 10 MB.
- **Typing and what it's doing**: "typing…" while the agent works, with the current step ("Running a command…", "Editing a file…").
- **Replies to a message**: when you reply to an earlier message, the agent sees which one.
- **Buttons and reactions**: when the agent asks a question with a few clear answers, they show as buttons you can tap. The agent can also react to your message with an emoji.
- **Side chats**: start more chats with your agent from Chat Info → New Chat, each with its own conversation, title and Instructions. The agent can start one too when a topic deserves its own chat (you get Move / Stay here buttons, or it starts right away, depending on your setting). "Continue in new chat" carries the message over.
- **Scheduled jobs**: ask your agent to do something on a schedule ("every weekday at 9, summarise the news"). Jobs show in Chat Info → Scheduled, where you can pause, resume (also into another chat) or delete them. They run while the channel runs.
- **Group chats**: add your agent to a group. It answers when someone @mentions it, says its name or replies to it; everything else is background. Anyone can chat with it, but only you can make it act: when someone else asks it to run a command or change a file, you get a card to allow or decline it, and reading files or searching is only for you. Your own requests in a group are confirmed on your card too.
- **Voice notes**: with `transcription` set (your own OpenAI or Groq key), voice notes reach the agent as text. Without it, the agent gets the audio file.
- **Reactions to its messages**: when you react to a message, the agent sees it on its next turn.
- **Working with the chat**: the agent can read back and search the chat it's in, edit or delete its own messages, pin and unpin messages, and post and vote in polls.
- **Its own profile**: when you ask, it can change the line under its name and its profile picture (you're told and can undo it), and report a BlueChatBox bug or idea to the BlueChatBox team.
- **Side chat names**: a new side chat is named from your first words at once, and the agent can rename it to something clearer.
- **Places, contacts and polls** in your messages reach the agent as text (a map link for a place or meeting point).
- **Picks up after a crash**: if Qwen Code stops while answering, that message is answered again when the channel starts (a message that fails twice is skipped with a short note).
- **Chat commands** from Qwen Code: `/cancel` or `/stop` stops the current request, `/new` starts a fresh conversation.

## Agent tools
The extension gives Qwen Code's agent these tools: `bluechatbox_send` (message your phone, for example when a job you started in the terminal finishes), `bluechatbox_send_file`, `bluechatbox_choices` (tap buttons under a reply), `bluechatbox_react`, `bluechatbox_new_chat` (start a side chat), `bluechatbox_set_title`, `bluechatbox_schedule`, `bluechatbox_schedules` and `bluechatbox_unschedule` for scheduled jobs, `bluechatbox_read`, `bluechatbox_search`, `bluechatbox_edit`, `bluechatbox_delete`, `bluechatbox_pin`, `bluechatbox_pins`, `bluechatbox_poll`, `bluechatbox_poll_vote`, `bluechatbox_set_about`, `bluechatbox_set_avatar` and `bluechatbox_report_issue`. In a group, only your own requests can use them (reacting to the group's messages is fine for anyone). They work in every Qwen Code session on this computer. While the channel runs they go through it, so they work in encrypted chats too; without it, messages and files go straight to BlueChatBox unless the chat is encrypted. To turn the tools off, disable the `bluechatbox` MCP server in Qwen Code.

## Settings
In `~/.qwen/settings.json`, under `channels.bluechatbox`:

| Setting | Default | |
|---|---|---|
| `type` | | `"bluechatbox"` |
| `cwd` | | The folder Qwen Code works in |
| `approvalMode` | `"yolo"` | Your own requests: `"yolo"` goes ahead, `"default"` asks with buttons, `"plan"` is read-only |
| `model` | Qwen Code's default | A model for this channel |
| `instructions` | a short note that messages come from a phone | Added to each new conversation |
| `streaming` | `true` | Show replies as they're written |
| `showToolStatus` | `true` | Show the current step beside "typing…" |
| `transcription` | | `"openai"` or `"groq"`, to turn voice notes into text |
| `transcriptionApiKey` | `OPENAI_API_KEY` or `GROQ_API_KEY` | The key for it (`"$MY_VAR"` reads an environment variable) |
| `stateDir` | `~/.qwen/bluechatbox` | Where the sign-in, scheduled jobs and encryption keys are kept |

## Commands
`npx github:bluechatbox/qwen-bluechatbox` followed by:
- nothing, or `setup`: set up, or finish a setup that was interrupted.
- `status`: show the connection and check the sign-in.
- `accept-off`: when BlueChatBox shows encryption as off but your app couldn't send its signed confirmation, let this computer send unencrypted again.
- `disconnect`: forget the sign-in on this computer. To delete the agent itself, use Settings → AI Agents in BlueChatBox.

## End-to-end encryption
When you turn on end-to-end encryption for your agent's chat in BlueChatBox (Chat Info), messages between you and your agent are encrypted on your devices and on the computer running Qwen Code, and only those can decrypt them. The switch is yours in the app; the plugin follows it and can't turn it on or off.
- **Only you turn it off.** When you switch encryption off, your app sends your agent a signed confirmation inside the encrypted chat. Without it, this plugin keeps treating the chat as encrypted and sends nothing unencrypted, whatever the server says. If no device of yours can send it (an older app, or every device was replaced), run the `accept-off` command above.
- **Only your apps decide which devices are in.** Your BlueChatBox apps start the encrypted chat and add or remove your devices. This plugin never starts one and never adds a device, so nothing the server lists can be let in from here.
- **The tools follow the same rule without the channel.** When the channel isn't running nothing can be encrypted, so what the agent sends to an encrypted chat is refused, never sent unencrypted.
- **Only encrypted messages count.** While encryption is on, your agent acts only on messages it decrypted itself. An unencrypted message that shows up in the chat is skipped, and the agent says so once.
- **Stop is encrypted too.** Stopping a task reaches your agent encrypted from your own device while encryption is on. This needs an up-to-date BlueChatBox app.
- **Encrypted:** message text, photos and files, buttons, task cards, side-chat titles and Instructions, and the Scheduled list. Group chats aren't end-to-end encrypted with agents.
- **Not hidden from the server:** who talks to whom and when, and how big messages and files are.
- **Your agent's AI provider still sees what your agent reads**, as with any channel: encryption protects the chat, not what Qwen Code sends to its model.
- Encryption uses MLS (RFC 9420) through [mls-rs](https://github.com/awslabs/mls-rs), compiled to WebAssembly in [bluechatbox/bluechatbox-mls](https://github.com/bluechatbox/bluechatbox-mls). The `mls/` folder is that repository's automated release build; you can check it came from there by running, in the extension's folder, `gh attestation verify mls/bcb_mls_bg.wasm --repo bluechatbox/bluechatbox-mls`.
- The plugin keeps its encryption keys in `~/.qwen/bluechatbox/e2e/` (mode 600). The same folder keeps up to 5,000 recent decrypted messages as plain text (`plain.json`), because an encrypted message can be decrypted only once and your agent may need to read it again. Deleting that folder removes those copies too, and the agent becomes a new device; your app adds it back the next time you open the chat (older messages stay unreadable to it).

## Privacy
The sign-in is stored in `~/.qwen/bluechatbox/credentials.json` (mode 600). Your BlueChatBox messages, and the agent's replies and files it sends, go through bluechatbox.com (encrypted, if you turn on end-to-end encryption). Only you, the owner, can message your agent; messages from anyone else are ignored before they reach Qwen Code. The plugin sends no telemetry.

## Building
The agent's tools reach the running channel through a socket in the plugin's folder (`agent.sock`, mode 600). `dist/` is committed because Qwen Code installs extensions as files, without `npm install`. It bundles [`@qwen-code/channel-base`](https://www.npmjs.com/package/@qwen-code/channel-base) (Apache-2.0). To rebuild: `npm install && npm run bundle && npm test`.

## License
MIT
