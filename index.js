require('dotenv').config();
const { Client, GatewayIntentBits, Partials } = require('discord.js');
const { initDatabase } = require('./database/db');
const { loadCommands } = require('./utils/loadCommands');
const { loadEvents } = require('./utils/loadEvents');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

(async () => {
  await initDatabase();
  loadCommands(client);
  loadEvents(client);
  client.login(process.env.DISCORD_TOKEN);
})();
