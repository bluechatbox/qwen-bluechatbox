# Changelog

## 0.4.12
- Setting up is one command: `npx github:bluechatbox/qwen-bluechatbox`. It adds the extension to Qwen Code, connects your agent and offers to start it.
- Your agent says hello once it's ready to answer, not before.
- No BlueChatBox account yet? Scan the code in the terminal with your phone.

## 0.4.11
- A message you write right after approving your agent, before it runs for the first time, is now answered instead of skipped.

## 0.4.10
- When the channel isn't running, `bluechatbox_send` and `bluechatbox_send_file` now check for end-to-end encryption first: nothing is sent to an encrypted chat from there.

## 0.4.9
- If you remove the agent in BlueChatBox, Qwen Code now says so and lets you connect again straight away, instead of trying to reconnect.
- The agent's first hello is in the language you use BlueChatBox in.

## 0.4.8
- When you sign in on a new phone or browser, your agent sends its commands, side chat titles and scheduled jobs again, so that device can read them in an end-to-end encrypted chat.

## 0.4.7
- Your agent's commands and skills can show in the BlueChatBox app when you type "/" (in app versions that have the list). In an end-to-end encrypted chat, the list is encrypted too.

## 0.4.6
- One message's files now have a limit together: up to 20 files, 100 MB and 2 minutes. If some are left out, the agent says so.

## 0.4.5
- The README now says that recent decrypted messages (up to 5,000) are kept as plain text on the computer running the agent. Nothing else changed.

## 0.4.4
- A message in your own chats with the agent is never handled as a group message, whatever the server labels it, so the checks for your chats (including encryption) always apply.

## 0.4.3
- With end-to-end encryption on for your chats with the agent, its replies in group chats were held back as if the group were encrypted too. Groups aren't part of your chats' encryption switch, so replies there now go out.

## 0.4.2
- A group message whose reply was cut short by a crash or restart is answered again on the next start, as the person who sent it (with their rights, not the owner's). Before, only the owner's own chats were covered.
- A meeting point reaches the agent as a meeting point, not as a plain location.

## 0.4.1
- In a group, a read-only command Qwen Code runs without asking (like `ls`) for someone else now goes to the owner's card instead of being refused: if they allow it, the message runs again with exactly that command allowed.

## 0.4.0
- Chat tools: `bluechatbox_read`, `_search`, `_edit`, `_delete`, `_pin`, `_pins`, `_poll`, `_poll_vote`; `bluechatbox_react` can name a message and take a reaction back.
- Profile and support tools: `bluechatbox_set_about`, `_set_avatar`, `_report_issue`. In a group, these tools work only on the owner's own requests.
- Side chat names: the agent is invited to pick a clearer title for a new side chat (`bluechatbox_set_title`).
- Places, meeting points, contacts and polls in messages reach the agent as text.
- A message whose reply was cut short by a crash or restart is answered again on the next start; after two tries it's skipped with a note.

## 0.3.0
- Side chats: each is its own Qwen Code conversation, with its title, Instructions and "Continue in new chat" context; the agent can start one (`bluechatbox_new_chat`, with Move / Stay here when the owner asks for that).
- Scheduled jobs: `bluechatbox_schedule` / `_schedules` / `_unschedule`. The plugin runs them and keeps the app's Scheduled list current; pause, resume (also into another chat) and delete in the app work.
- Group chats: answers when addressed; others' messages are background. Anyone can chat; for someone else, commands and file changes need the owner's OK on their card (BlueChatBox's ask_owner), and reading files or searching is only for the owner. The owner's own group requests are confirmed on their card.
- Voice notes become text with the owner's own OpenAI or Groq key (`transcription`, `transcriptionApiKey`).
- The owner's reactions reach the agent.
- Encryption now covers side-chat titles and Instructions and the Scheduled list (the OpenClaw plugin's encryption module).
- `approvalMode` now sets how the owner's own requests are approved; Qwen Code always runs in its asking mode so group requests can be checked.

## 0.2.0
- Task cards: a reply that takes more than about 20 seconds gets a card with the current step and a Stop button (encrypted too).
- Qwen Code's questions show as buttons, one question at a time; typed answers count.
- Agent tools through a bundled MCP server: `bluechatbox_send`, `bluechatbox_send_file`, `bluechatbox_choices` (buttons under the next reply) and `bluechatbox_react`. While the channel runs they go through it, so they work in encrypted chats.

## 0.1.0
- First release: a Qwen Code channel for BlueChatBox. Replies stream into the app, approval requests show as buttons, photos and files reach the agent, typing status shows the current step, and end-to-end encryption (MLS) follows the switch in the app.
