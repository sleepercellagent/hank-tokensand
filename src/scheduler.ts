/**
 * Community Organizer — scheduled event reminders.
 *
 * Posts 30-minute and 15-minute advance warnings (plus on-time announcements)
 * for each hackathon milestone to the Discord announcements channel.
 *
 * Channel resolution order:
 *   1. DISCORD_ANNOUNCE_CHANNEL_ID env var
 *   2. First text channel named 'announcements' in the guild
 *   3. First text channel named 'general' in the guild
 *
 * All times are Eastern (EDT = UTC−4) on 2026-05-23.
 */

import { Client, TextChannel, ChannelType } from 'discord.js';

// ── Event schedule ────────────────────────────────────────────────────────────

type HackEvent = {
  name: string;
  emoji: string;
  timeET: string;        // HH:MM — for display
  utcISO: string;        // Full ISO-8601 UTC timestamp
  cta?: string;          // Optional call-to-action appended to 15-min reminder
};

const EVENTS: HackEvent[] = [
  {
    name: 'Doors Open',
    emoji: '🚪',
    timeET: '9:00 AM',
    utcISO: '2026-05-23T13:00:00.000Z',
  },
  {
    name: 'Keynote & Opening Remarks',
    emoji: '🎤',
    timeET: '9:45 AM',
    utcISO: '2026-05-23T13:45:00.000Z',
  },
  {
    name: 'Start Coding!',
    emoji: '💻',
    timeET: '11:00 AM',
    utcISO: '2026-05-23T15:00:00.000Z',
    cta: 'Make sure your repo is public and your team is registered!',
  },
  {
    name: 'Lunch',
    emoji: '🍕',
    timeET: '1:30 PM',
    utcISO: '2026-05-23T17:30:00.000Z',
    cta: 'Take a break, refuel, and get back to building!',
  },
  {
    name: 'Project Submission Deadline',
    emoji: '📤',
    timeET: '4:30 PM',
    utcISO: '2026-05-23T20:30:00.000Z',
    cta: '⚠️ Hard cutoff! Use `/submit` in this server AND submit your Devpost entry with a 3-minute demo recording!',
  },
  {
    name: 'Finalists Presentations & Judging',
    emoji: '👩‍💻',
    timeET: '5:00 PM',
    utcISO: '2026-05-23T21:00:00.000Z',
    cta: 'Shortlisted teams, be ready to present your 3-minute demo!',
  },
  {
    name: 'Awards Ceremony',
    emoji: '🏆',
    timeET: '7:00 PM',
    utcISO: '2026-05-23T23:00:00.000Z',
    cta: 'Congratulations to all teams — time to celebrate!',
  },
];

const THIRTY_MIN_MS = 30 * 60 * 1000;
const FIFTEEN_MIN_MS = 15 * 60 * 1000;

// ── Message builders ──────────────────────────────────────────────────────────

function msg30(event: HackEvent): string {
  return (
    `⏰ **30 minutes until ${event.emoji} ${event.name}** (${event.timeET} ET)\n` +
    (event.cta ? `\n${event.cta}` : '')
  ).trim();
}

function msg15(event: HackEvent): string {
  return (
    `⚡ **15 minutes until ${event.emoji} ${event.name}!** (${event.timeET} ET)\n` +
    (event.cta ? `\n${event.cta}` : '')
  ).trim();
}

function msgNow(event: HackEvent): string {
  const body: string[] = [`${event.emoji} **${event.name} — happening now!** (${event.timeET} ET)`];
  if (event.cta) body.push(event.cta);
  return body.join('\n');
}

// ── Channel resolver ──────────────────────────────────────────────────────────

async function resolveChannel(client: Client): Promise<TextChannel | null> {
  const channelId = process.env.DISCORD_ANNOUNCE_CHANNEL_ID;
  if (channelId) {
    try {
      const ch = await client.channels.fetch(channelId);
      if (ch && ch.type === ChannelType.GuildText) return ch as TextChannel;
    } catch {
      console.warn('[scheduler] DISCORD_ANNOUNCE_CHANNEL_ID set but channel not found:', channelId);
    }
  }

  const guildId = process.env.DISCORD_GUILD_ID;
  if (!guildId) return null;

  const guild = client.guilds.cache.get(guildId);
  if (!guild) return null;

  const names = ['announcements', 'general'];
  for (const name of names) {
    const ch = guild.channels.cache.find(
      (c) => c.type === ChannelType.GuildText && c.name === name,
    ) as TextChannel | undefined;
    if (ch) return ch;
  }

  // Last resort: first text channel in the guild
  const first = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildText,
  ) as TextChannel | undefined;
  return first ?? null;
}

// ── Scheduler ─────────────────────────────────────────────────────────────────

export function startScheduler(client: Client): void {
  const now = Date.now();
  let scheduled = 0;

  for (const event of EVENTS) {
    const eventMs = new Date(event.utcISO).getTime();
    const ms30    = eventMs - THIRTY_MIN_MS;
    const ms15    = eventMs - FIFTEEN_MIN_MS;

    const schedule = (fireMs: number, buildMsg: (e: HackEvent) => string) => {
      const delay = fireMs - now;
      if (delay <= 0) return; // already past

      setTimeout(async () => {
        try {
          const channel = await resolveChannel(client);
          if (!channel) {
            console.error('[scheduler] no announcement channel found');
            return;
          }
          await channel.send(buildMsg(event));
          console.log(`[scheduler] posted reminder for "${event.name}" at ${new Date().toISOString()}`);
        } catch (e) {
          console.error(`[scheduler] failed to post reminder for ${event.name}`, e);
        }
      }, delay);

      scheduled++;
    };

    schedule(ms30, msg30);
    schedule(ms15, msg15);
    schedule(eventMs, msgNow);
  }

  console.log(`[scheduler] ${scheduled} reminders queued for ${EVENTS.length} events`);
}
