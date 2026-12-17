// BlueChatBox channel plugin for Qwen Code. See README.md.
import type { ChannelPlugin } from "@qwen-code/channel-base";
import { BlueChatBoxChannel } from "./channel.js";

export { BlueChatBoxChannel } from "./channel.js";

const INSTRUCTIONS = "Messages in this conversation come from your owner's phone or computer through the BlueChatBox app. Answer like a chat message: short paragraphs, plain text or light Markdown, no tables. Lists are fine.";

export const plugin: ChannelPlugin = {
  channelType: "bluechatbox",
  displayName: "BlueChatBox",
  defaultSessionScope: "user",
  createChannel: (name, config, bridge, options) => new BlueChatBoxChannel(name, {
    ...config,
    // Only the agent's owner reaches Qwen Code: the plugin drops everyone else before ChannelBase sees a
    // message, so ChannelBase's own allowlist has nothing left to filter.
    privatePolicy: "open",
    allowedUsers: config.allowedUsers ?? [],
    instructions: config.instructions || INSTRUCTIONS,
  } as any, bridge, options),
};
