const { Events, ActivityType, EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { db } = require('../database/db');
const { cacheGuildInvites } = require('../utils/inviteTracker');

async function endGiveaway(client, gw) {
  db.prepare('UPDATE giveaways SET ended = 1 WHERE id = ?').run(gw.id);
  const channel = client.channels.cache.get(gw.channel_id);
  if (!channel) return;

  const entries = db.prepare('SELECT user_id FROM giveaway_entries WHERE giveaway_id = ?').all(gw.id);
  const msg = gw.message_id ? await channel.messages.fetch(gw.message_id).catch(() => null) : null;

  if (entries.length === 0) {
    const embed = new EmbedBuilder().setColor(0xed4245).setTitle('🎉 Giveaway Ended')
      .setDescription(`**Prize:** ${gw.prize}\n\n❌ No one entered the giveaway.`)
      .setTimestamp();
    if (msg) await msg.edit({ embeds: [embed], components: [] }).catch(() => {});
    await channel.send({ embeds: [embed] }).catch(() => {});
    return;
  }

  // Pick winners
  const shuffled = entries.sort(() => Math.random() - 0.5);
  const winners = shuffled.slice(0, Math.min(gw.winner_count, entries.length));
  const winnerMentions = winners.map(w => `<@${w.user_id}>`).join(', ');

  const embed = new EmbedBuilder().setColor(0x57f287).setTitle('🎉 Giveaway Ended!')
    .setDescription(`**Prize:** ${gw.prize}\n**Winner(s):** ${winnerMentions}`)
    .setFooter({ text: `${entries.length} total entries` }).setTimestamp();

  if (msg) await msg.edit({ embeds: [embed], components: [] }).catch(() => {});
  await channel.send({ content: `🎊 Congratulations ${winnerMentions}! You won ${gw.prize}! Enjoy your prize!`, embeds: [embed] }).catch(() => {});
}

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`✅ Logged in as ${client.user.tag}`);

    function updatePresence() {
      const totalMembers = client.guilds.cache.reduce((sum, g) => sum + g.memberCount, 0);
      client.user.setPresence({
        status: 'dnd',
        activities: [{ name: `out ${totalMembers.toLocaleString()} members`, type: ActivityType.Watching }],
      });
    }

    updatePresence();
    setInterval(updatePresence, 60_000); // keep the member count fresh

    // Cache every guild's invites so we can tell who invited a new member
    for (const guild of client.guilds.cache.values()) {
      cacheGuildInvites(guild).catch(() => {});
    }

    // Temp role expiry poller
    setInterval(async () => {
      const expired = db.prepare('SELECT * FROM temp_roles WHERE expires_at <= ?').all(Date.now());
      for (const t of expired) {
        db.prepare('DELETE FROM temp_roles WHERE id = ?').run(t.id);
        const guild = client.guilds.cache.get(t.guild_id);
        const member = guild ? await guild.members.fetch(t.user_id).catch(() => null) : null;
        if (member) await member.roles.remove(t.role_id, 'Temporary role expired').catch(() => {});
      }
    }, 30_000);

    // Giveaway poller
    setInterval(async () => {
      const ended = db.prepare('SELECT * FROM giveaways WHERE ended = 0 AND ends_at <= ?').all(Date.now());
      for (const gw of ended) await endGiveaway(client, gw);
    }, 10_000);
  },
};
