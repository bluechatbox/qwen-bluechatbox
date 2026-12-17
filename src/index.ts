// BlueChatBox channel plugin for Qwen Code. See README.md.
import type { ChannelPlugin } from "@qwen-code/channel-base";
import { BlueChatBoxChannel } from "./channel.js";

export { BlueChatBoxChannel } from "./channel.js";

const INSTRUCTIONS = "Messages in this conversation come through the BlueChatBox app, from your owner's phone or computer (or, in a group, from the people there). Answer like a chat message: short paragraphs, plain text or light Markdown, no tables. Lists are fine.";

export const plugin: ChannelPlugin = {
  channelType: "bluechatbox",
  displayName: "BlueChatBox",
  defaultSessionScope: "user",
  envResolvableConfigFields: ["transcriptionApiKey"],
  createChannel: (name, config, bridge, options) => {
    // Qwen Code asks before running commands, editing files or fetching pages ("default"), so that in a group
    // the owner can OK what others ask for. The owner's own requests follow approvalMode (default "yolo":
    // allowed at once; "default": Allow / Reject buttons). "plan" keeps Qwen Code read-only everywhere.
    const ownerApprovalMode = String(config.approvalMode ?? "yolo");
    return new BlueChatBoxChannel(name, {
      ...config,
      ownerApprovalMode,
      approvalMode: ownerApprovalMode === "plan" ? "plan" : "default",
      // Only the agent's owner (and, in groups, people there) reach Qwen Code: the plugin filters before
      // ChannelBase sees a message, so ChannelBase's own allowlist has nothing left to filter.
      privatePolicy: "open",
      allowedUsers: config.allowedUsers ?? [],
      instructions: config.instructions || INSTRUCTIONS,
    } as any, bridge, options);
  },
};
