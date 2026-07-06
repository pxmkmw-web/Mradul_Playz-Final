const fs = require('fs');
const path = require('path');

function loadCommands(client) {
  client.commands = new Map();
  const commandsPath = path.join(__dirname, '..', 'commands');

  for (const category of fs.readdirSync(commandsPath)) {
    const categoryPath = path.join(commandsPath, category);
    if (!fs.statSync(categoryPath).isDirectory()) continue;

    for (const file of fs.readdirSync(categoryPath).filter((f) => f.endsWith('.js'))) {
      let exported;
      try {
        exported = require(path.join(categoryPath, file));
      } catch (err) {
        console.warn(`[WARN] Could not load ${file}:`, err.message);
        continue;
      }

      const items = Array.isArray(exported) ? exported : [exported];
      for (const command of items) {
        if (!command || !command.data || !command.execute) continue;
        command.category = category;
        client.commands.set(command.data.name, command);
      }
    }
  }

  console.log(`✅ Loaded ${client.commands.size} commands.`);
}

module.exports = { loadCommands };
