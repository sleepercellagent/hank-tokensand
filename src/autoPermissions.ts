/**
 * Auto-permissions — runs on every bot startup.
 *
 * Sweeps every text channel in the guild and ensures the bot has explicit
 * View Channel + Send Messages + Read Message History permission overwrites.
 * This covers private channels that would otherwise inherit @everyone's
 * denied permissions and block Hank from receiving messages.
 *
 * Requires MANAGE_CHANNELS permission on the bot role.
 */

import { Client, ChannelType, PermissionFlagsBits, TextChannel } from 'discord.js';

const REQUIRED = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.ReadMessageHistory,
];

export async function autoGrantChannelPermissions(client: Client): Promise<void> {
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!guildId) return;

  const guild = client.guilds.cache.get(guildId);
  if (!guild) return;

  const botMember = guild.members.cache.get(client.user!.id)
    ?? await guild.members.fetch(client.user!.id);

  if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
    console.warn('[autoPermissions] bot lacks MANAGE_CHANNELS — cannot set channel overwrites. Re-invite with updated permissions.');
    return;
  }

  const channels = guild.channels.cache.filter(
    (c) => c.type === ChannelType.GuildText,
  );

  let fixed = 0;
  let skipped = 0;

  for (const [, channel] of channels) {
    const tc = channel as TextChannel;
    const existing = tc.permissionOverwrites.cache.get(client.user!.id);
    const alreadySet = existing && REQUIRED.every((flag) => existing.allow.has(flag));

    if (alreadySet) {
      skipped++;
      continue;
    }

    try {
      await tc.permissionOverwrites.edit(client.user!.id, {
        ViewChannel:        true,
        SendMessages:       true,
        ReadMessageHistory: true,
      });
      console.log(`[autoPermissions] granted access to #${tc.name}`);
      fixed++;
    } catch (e) {
      console.warn(`[autoPermissions] could not set permissions for #${tc.name}:`, (e as Error).message);
    }
  }

  console.log(`[autoPermissions] done — ${fixed} channels fixed, ${skipped} already set`);
}
