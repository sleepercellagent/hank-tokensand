import {
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';

export const HANK_VOICE = {
  intakeOk: (team: string) =>
    `Hackathon Hank here! Team **${team}** — repo checks passed and your submission is in the system. ` +
    `The Judge Agent is reviewing now. I'll DM you your preliminary score in a moment.\n\n` +
    `Don't forget: submit your **3-minute demo recording** on Devpost by **4:30 PM ET** too!`,

  intakeFailPrivate: (url: string) =>
    `Hackathon Hank here. Your repo at ${url} appears to be private or unreachable. ` +
    `It must be **public** to qualify for the tokens& Agentic Engineering Hack. Fix it and resubmit with \`/submit\`.`,

  intakeFailMissing: (missing: string) =>
    `Hackathon Hank here. Your repo is missing required files: **${missing}**.\n\n` +
    `Required for tokens& submission:\n` +
    `- \`README.md\` (root) — setup instructions and what your agent does\n\n` +
    `Fix this and resubmit with \`/submit\`.`,

  intakeFailDb: (detail?: string) =>
    `Hackathon Hank here. Something went wrong saving your submission${detail ? ` (${detail})` : ''}. ` +
    `Please try again or flag a human from the tokens& team.`,

  judgeResult: (team: string, total: number, techScore: number, toolUseScore: number, shortlisted: boolean) => {
    const autoLines =
      `Tech Implementation auto-score: **${techScore.toFixed(1)}/5**\n` +
      `Tool Use auto-score: **${toolUseScore.toFixed(1)}/5** (based on sponsor tracks listed)`;
    const shortlistLine = shortlisted
      ? `\n\n🎉 **Team ${team} is on the shortlist!** See you at 5 PM presentations.`
      : `\n\nFinal scores are determined by human judges at the **5 PM presentation round**. Good luck!`;
    return (
      `Hackathon Hank here! The Judge Agent has processed **${team}**'s submission.\n\n` +
      `**Preliminary Score: ${total}/100**\n` +
      `${autoLines}\n` +
      `*(Autonomy, Idea, and Presentation scores finalized by judges at 5 PM.)*` +
      shortlistLine
    );
  },
};

export function buildSubmitModal(): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId('submit-modal')
    .setTitle('tokens& Agentic Hack — Submit');

  const team = new TextInputBuilder()
    .setCustomId('team_name')
    .setLabel('Team Name')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(100);

  const members = new TextInputBuilder()
    .setCustomId('team_members')
    .setLabel('Team Members (Discord handles, comma-separated)')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setPlaceholder('@alice, @bob, @carol');

  const github = new TextInputBuilder()
    .setCustomId('github_url')
    .setLabel('GitHub Repo URL (must be public)')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setPlaceholder('https://github.com/org/repo');

  const sponsors = new TextInputBuilder()
    .setCustomId('sponsor_tracks')
    .setLabel('Sponsor Tools Used (comma-separated, min 2)')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setPlaceholder('Nimble, ClickHouse, Senso');

  const demo = new TextInputBuilder()
    .setCustomId('demo_endpoint')
    .setLabel('Live Demo Endpoint (optional, returns 200)')
    .setStyle(TextInputStyle.Short)
    .setRequired(false)
    .setPlaceholder('https://your-agent.example.com/demo');

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(team),
    new ActionRowBuilder<TextInputBuilder>().addComponents(members),
    new ActionRowBuilder<TextInputBuilder>().addComponents(github),
    new ActionRowBuilder<TextInputBuilder>().addComponents(sponsors),
    new ActionRowBuilder<TextInputBuilder>().addComponents(demo),
  );

  return modal;
}
