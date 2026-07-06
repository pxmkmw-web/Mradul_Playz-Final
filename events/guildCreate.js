const { Events } = require('discord.js');
const { db } = require('../database/db');
const { cacheGuildInvites } = require('../utils/inviteTracker');

module.exports = {
  name: Events.GuildCreate,
  async execute(guild) {
    console.log(`✅ Joined server: ${guild.name} (${guild.id})`);
    cacheGuildInvites(guild).catch(() => {});
    try {
      // Create the Misi Bypass role if it doesn't exist
      let bypassRole = guild.roles.cache.find(r => r.name === 'Misi Bypass');
      if (!bypassRole) {
        bypassRole = await guild.roles.create({
          name: 'Misi Bypass',
          color: 0x5865f2,
          reason: 'Misi Bot — bypass role for automod',
          permissions: [],
        });
      }
      // Store the role ID in guild config
      db.prepare(
        'INSERT OR IGNORE INTO guild_config (guild_id, bypass_role_id) VALUES (?, ?) ' +
        'ON CONFLICT(guild_id) DO UPDATE SET bypass_role_id = excluded.bypass_role_id'
      ).run(guild.id, bypassRole.id);
      console.log(`✅ Misi Bypass role created in ${guild.name}`);
    } catch (err) {
      console.error(`Failed to create Misi Bypass role in ${guild.name}:`, err.message);
    }
  },
};
