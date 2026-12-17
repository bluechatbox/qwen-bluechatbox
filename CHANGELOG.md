# Changelog

## 0.2.0
- Task cards: a reply that takes more than about 20 seconds gets a card with the current step and a Stop button (encrypted too).
- Qwen Code's questions show as buttons, one question at a time; typed answers count.
- Agent tools through a bundled MCP server: `bluechatbox_send`, `bluechatbox_send_file`, `bluechatbox_choices` (buttons under the next reply) and `bluechatbox_react`. While the channel runs they go through it, so they work in encrypted chats.

## 0.1.0
- First release: a Qwen Code channel for BlueChatBox. Replies stream into the app, approval requests show as buttons, photos and files reach the agent, typing status shows the current step, and end-to-end encryption (MLS) follows the switch in the app.
