import 'dotenv/config';
import { REST, Routes, SlashCommandBuilder } from 'discord.js';

const token = process.env.DISCORD_TOKEN!;
const clientId = process.env.DISCORD_CLIENT_ID!;
const guildId = process.env.DISCORD_GUILD_ID;

const commands = [
  new SlashCommandBuilder()
    .setName('submit')
    .setDescription('Submit your hackathon project to Hank.')
    .toJSON(),

  new SlashCommandBuilder()
    .setName('review')
    .setDescription('Get a go/no-go review of your GitHub repo before submitting to DevPost.')
    .addStringOption((opt) =>
      opt
        .setName('github_url')
        .setDescription('Your public GitHub repo URL (e.g. https://github.com/org/repo)')
        .setRequired(true),
    )
    .toJSON(),
];

(async () => {
  const rest = new REST({ version: '10' }).setToken(token);
  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commands });
    console.log(`Registered guild commands for ${guildId}`);
  } else {
    await rest.put(Routes.applicationCommands(clientId), { body: commands });
    console.log('Registered global commands (may take up to 1h to propagate)');
  }
})();
