require('dotenv').config();
const { REST, Routes } = require('discord.js');
const fs = require('fs');
const path = require('path');

const commands = [];
const commandsPath = path.join(__dirname, 'commands');

for (const category of fs.readdirSync(commandsPath)) {
  const categoryPath = path.join(commandsPath, category);
  if (!fs.statSync(categoryPath).isDirectory()) continue;

  for (const file of fs.readdirSync(categoryPath).filter((f) => f.endsWith('.js'))) {
    const filePath = path.join(categoryPath, file);
    let exported;
    try {
      exported = require(filePath);
    } catch (err) {
      console.warn(`[WARN] Could not load ${file}:`, err.message);
      continue;
    }

    const items = Array.isArray(exported) ? exported : [exported];
    for (const item of items) {
      if (!item || !item.data) {
        console.warn(`[WARN] Skipping an export in ${file} — no "data" field.`);
        continue;
      }
      commands.push(item.data.toJSON());
      console.log(`  + /${item.data.name}`);
    }
  }
}

const rest = new REST().setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log(`\n📡 Deploying ${commands.length} global slash commands...`);
    await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands });
    console.log(`✅ Successfully deployed ${commands.length} global commands.`);
    console.log('⏳ Discord may take up to 1 hour to roll them out to all servers.');
  } catch (err) {
    console.error('❌ Deploy failed:', err.message);
    if (err.rawError) console.error('Discord error details:', JSON.stringify(err.rawError, null, 2));
  }
})();
