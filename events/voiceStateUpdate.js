const { Events } = require('discord.js');
const { db, getLevelConfig, xpForLevel } = require('../database/db');

const VC_XP_PER_10MIN = 30; // same as 30 messages

module.exports = {
  name: Events.VoiceStateUpdate,
  async execute(oldState, newState) {
    const guildId = newState.guild.id;
    const userId = newState.member?.user?.id;
    if (!userId || newState.member?.user?.bot) return;

    const cfg = getLevelConfig(guildId);
    if (!cfg.enabled) return;

    // User joined a VC
    if (!oldState.channelId && newState.channelId) {
      db.prepare('INSERT OR REPLACE INTO vc_sessions (guild_id, user_id, joined_at) VALUES (?, ?, ?)')
        .run(guildId, userId, Date.now());
    }

    // User left a VC
    if (oldState.channelId && !newState.channelId) {
      const session = db.prepare('SELECT * FROM vc_sessions WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
      if (!session) return;
      db.prepare('DELETE FROM vc_sessions WHERE guild_id = ? AND user_id = ?').run(guildId, userId);

      const minutesSpent = (Date.now() - session.joined_at) / 60000;
      const xpGained = Math.floor(minutesSpent / 10) * VC_XP_PER_10MIN;
      if (xpGained <= 0) return;

      let row = db.prepare('SELECT * FROM levels WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
      if (!row) {
        db.prepare('INSERT OR IGNORE INTO levels (guild_id, user_id) VALUES (?, ?)').run(guildId, userId);
        row = { xp: 0, level: 0 };
      }

      const newXp = (row.xp || 0) + xpGained;
      let newLevel = row.level || 0;
      while (xpForLevel(newLevel + 1) <= newXp) newLevel++;
      db.prepare('UPDATE levels SET xp = ?, level = ? WHERE guild_id = ? AND user_id = ?').run(newXp, newLevel, guildId, userId);

      if (newLevel > (row.level || 0) && cfg.channel_id) {
        const ch = newState.guild.channels.cache.get(cfg.channel_id);
        if (ch) ch.send(`🎉 <@${userId}> leveled up to **Level ${newLevel}** from VC time!`).catch(() => {});
      }
    }
  },
};
