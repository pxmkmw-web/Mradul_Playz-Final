const fs = require('fs');
const path = require('path');

function loadEvents(client) {
  const eventsPath = path.join(__dirname, '..', 'events');
  const files = fs.readdirSync(eventsPath).filter((f) => f.endsWith('.js'));

  for (const file of files) {
    const exported = require(path.join(eventsPath, file));

    // Support both single-export and array-of-events (e.g. reactionRoles.js)
    const events = Array.isArray(exported) ? exported : [exported];

    for (const event of events) {
      if (!event.name || !event.execute) continue;

      if (event.once) {
        client.once(event.name, (...args) => event.execute(...args));
      } else {
        client.on(event.name, (...args) => event.execute(...args));
      }
    }
  }

  console.log(`✅ Registered events.`);
}

module.exports = { loadEvents };
