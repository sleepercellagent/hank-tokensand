import 'dotenv/config';
import { Client, GatewayIntentBits, Interaction, Message, MessageFlags } from 'discord.js';
import { buildSubmitModal, HANK_VOICE } from './hank';
import { intake } from './intakeAgent';
import { judge } from './judgeAgent';
import { reviewRepo } from './reviewAgent';
import { handleMention, buildEscalationMessage, buildFallbackMessage, findRecentGithubUrls } from './commsAgent';
import { checkRateLimit, audit } from './guardian';
import { startScheduler } from './scheduler';
import { autoGrantChannelPermissions } from './autoPermissions';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once('ready', async () => {
  console.log(`Hank online as ${client.user?.tag}`);
  await autoGrantChannelPermissions(client);
  startScheduler(client);
});

// ── Slash commands + modals ────────────────────────────────────────────────────
client.on('interactionCreate', async (interaction: Interaction) => {
  try {
    if (interaction.isChatInputCommand() && interaction.commandName === 'submit') {
      await interaction.showModal(buildSubmitModal());
      return;
    }

    if (interaction.isChatInputCommand() && interaction.commandName === 'review') {
      const githubUrl = interaction.options.getString('github_url', true).trim();
      const userId    = interaction.user.id;

      const verdict = checkRateLimit(userId);
      if (!verdict.allow) {
        await interaction.reply({ content: 'Easy there — wait a few seconds and try again.', flags: MessageFlags.Ephemeral });
        return;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      await audit({ action: 'review_requested', actorId: userId, detail: githubUrl });

      try {
        const result = await reviewRepo(githubUrl);
        // Split long feedback into chunks if needed (Discord limit: 2000 chars)
        const chunks = splitMessage(result.feedback, 1900);
        await interaction.editReply(chunks[0]);
        for (let i = 1; i < chunks.length; i++) {
          await interaction.followUp({ content: chunks[i], flags: MessageFlags.Ephemeral });
        }
        await audit({
          action: 'review_completed',
          actorId: userId,
          detail: `url=${githubUrl} score=${result.estimatedScore} go=${result.go}`,
        });
      } catch (e) {
        console.error('[review] failed', e);
        await interaction.editReply('Hank ran into an error fetching your repo via Nimble. Make sure it\'s a public GitHub URL and try again.');
      }
      return;
    }

    if (interaction.isModalSubmit() && interaction.customId === 'submit-modal') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const userId = interaction.user.id;

      const verdict = checkRateLimit(userId);
      if (!verdict.allow) {
        await interaction.editReply('Hackathon Hank here. Easy there — wait a few seconds and try again.');
        await audit({ action: 'rate_limited', actorId: userId });
        return;
      }

      const teamName      = interaction.fields.getTextInputValue('team_name').trim();
      const teamMembers   = interaction.fields.getTextInputValue('team_members')
        .split(',').map((m) => m.trim()).filter(Boolean);
      const githubUrl     = interaction.fields.getTextInputValue('github_url').trim();
      const sponsorTracks = interaction.fields.getTextInputValue('sponsor_tracks')
        .split(',').map((s) => s.trim()).filter(Boolean);
      const demoEndpoint  = interaction.fields.getTextInputValue('demo_endpoint').trim();

      const result = await intake({ discordUserId: userId, teamName, teamMembers, githubUrl, sponsorTracks, demoEndpoint });

      if (!result.ok) {
        let msg: string;
        switch (result.reason) {
          case 'repo_private':
            msg = HANK_VOICE.intakeFailPrivate(result.detail ?? githubUrl);
            break;
          case 'repo_missing_files':
            msg = HANK_VOICE.intakeFailMissing(result.detail ?? 'unknown');
            break;
          default:
            msg = HANK_VOICE.intakeFailDb(result.detail);
        }
        await interaction.editReply(msg);
        await audit({ action: 'intake_rejected', actorId: userId, detail: result.reason });
        return;
      }

      await interaction.editReply(HANK_VOICE.intakeOk(result.submission.team_name));
      await audit({ action: 'intake_verified', actorId: userId, submissionId: result.submission.id });

      // Hand off to Judge — fire-and-forget; becomes a bus event in v2
      judge(client, result.submission.id, userId).catch((e) =>
        console.error('[judge] unhandled', e),
      );
    }
  } catch (err) {
    console.error('[interaction] error', err);
    if (interaction.isRepliable() && !interaction.replied) {
      await interaction
        .reply({ content: 'Hank hit an error. Please try again.', flags: MessageFlags.Ephemeral })
        .catch(() => {});
    }
  }
});

// ── @mention handler (Comms Agent) ────────────────────────────────────────────
client.on('messageCreate', async (message: Message) => {
  // Debug: log every message received (remove after confirming intents work)
  console.log(`[debug] messageCreate channel=${message.channelId} author=${message.author.tag} bot=${message.author.bot} content="${message.content.slice(0, 80)}"`);

  if (message.author.bot) return;
  const mentionedUser = client.user && message.mentions.has(client.user);
  const mentionedRole = message.mentions.roles.size > 0 || /<@&\d+>/.test(message.content);
  if (!mentionedUser && !mentionedRole) return;

  const userId = message.author.id;

  const verdict = checkRateLimit(userId);
  if (!verdict.allow) {
    await message.reply('Easy there — give me a few seconds between questions.');
    await audit({ action: 'rate_limited', actorId: userId });
    return;
  }

  const result = handleMention(message);

  if (result.type === 'review') {
    const urls = result.githubUrls;
    const plural = urls.length > 1;

    await message.reply(
      `Hackathon Hank here! Scanning ${plural ? `**${urls.length} repos**` : `**${urls[0]}**`} with Nimble now — give me a moment… 🔍`
    );
    await audit({ action: 'review_requested', actorId: userId, detail: urls.join(', ') });

    // Run all reviews in parallel
    const results = await Promise.allSettled(urls.map((url) => reviewRepo(url)));

    for (let i = 0; i < results.length; i++) {
      const url = urls[i];
      const outcome = results[i];

      if (outcome.status === 'rejected') {
        await message.reply(`❌ **Repo ${i + 1}:** Error scanning \`${url}\` — make sure it's a public GitHub repo.`);
        continue;
      }

      const review = outcome.value;
      const header = plural ? `**Repo ${i + 1}: ${url}**\n` : '';
      const chunks = splitMessage(header + review.feedback, 1900);
      for (const chunk of chunks) {
        await message.reply(chunk);
      }
      await audit({
        action: 'review_completed',
        actorId: userId,
        detail: `url=${url} score=${review.estimatedScore} go=${review.go}`,
      });
    }

  } else if (result.type === 'review_lookup') {
    // "review that link" — look back in channel history for URLs
    const foundUrls = await findRecentGithubUrls(message);
    if (foundUrls.length > 0) {
      const plural = foundUrls.length > 1;
      await message.reply(
        `On it! Scanning ${plural ? `**${foundUrls.length} repos**` : `**${foundUrls[0]}**`} with Nimble now — give me a moment… 🔍`
      );
      await audit({ action: 'review_requested', actorId: userId, detail: foundUrls.join(', ') });

      const results = await Promise.allSettled(foundUrls.map((url) => reviewRepo(url)));
      for (let i = 0; i < results.length; i++) {
        const url = foundUrls[i];
        const outcome = results[i];
        if (outcome.status === 'rejected') {
          await message.reply(`❌ Error scanning \`${url}\` — make sure it's a public GitHub repo.`);
          continue;
        }
        const review = outcome.value;
        const header = plural ? `**Repo ${i + 1}: ${url}**\n` : '';
        const chunks = splitMessage(header + review.feedback, 1900);
        for (const chunk of chunks) {
          await message.reply(chunk);
        }
        await audit({ action: 'review_completed', actorId: userId, detail: `url=${url} score=${review.estimatedScore} go=${review.go}` });
      }
    } else {
      await message.reply(
        `Hackathon Hank here! I didn't find a GitHub URL in your recent messages.\n\n` +
        `Paste your public repo URL directly:\n` +
        `\`/review https://github.com/your-org/your-repo\``,
      );
    }
    await audit({ action: 'mention_reply', actorId: userId, detail: 'review_lookup' });

  } else if (result.type === 'review_prompt') {
    // User asked for a review but didn't include a URL — ask for it
    await message.reply(
      `Hackathon Hank here! I can review your repo against the judging criteria and tell you if it's ready for DevPost.\n\n` +
      `Just paste your **public GitHub repo URL** in this message or use:\n` +
      `\`/review https://github.com/your-org/your-repo\``,
    );
    await audit({ action: 'mention_reply', actorId: userId, detail: 'review_prompt' });

  } else if (result.type === 'answered') {
    await message.reply(result.answer);
    await audit({ action: 'mention_reply', actorId: userId, detail: 'faq_match' });

  } else if (result.type === 'escalate') {
    await message.reply(buildEscalationMessage(result.reason));
    await audit({ action: 'escalated', actorId: userId, detail: result.reason });

  } else {
    await message.reply(buildFallbackMessage());
    await audit({ action: 'mention_reply', actorId: userId, detail: 'fallback' });
  }
});

// ── Utilities ─────────────────────────────────────────────────────────────────

function splitMessage(text: string, maxLen = 1900): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  let current = '';
  for (const line of text.split('\n')) {
    if ((current + '\n' + line).length > maxLen) {
      chunks.push(current);
      current = line;
    } else {
      current = current ? current + '\n' + line : line;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

client.login(process.env.DISCORD_TOKEN);
