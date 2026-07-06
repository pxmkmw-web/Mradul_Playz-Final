const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { db, getGuildConfig } = require('../../database/db');

module.exports = {
  data: new SlashCommandBuilder().setName('leaderboard').setDescription('View the richest users in this server'),
  async execute(interaction) {
    const guildId = interaction.guild.id;
    const currency = getGuildConfig(guildId)?.currency_name || 'coins';
    const rows = db.prepare('SELECT user_id, wallet + bank as total FROM economy WHERE guild_id = ? ORDER BY total DESC LIMIT 10').all(guildId);
    if (!rows.length) return interaction.reply({ content: `There's no economy data to display yet. Start earning some ${currency} first!`, ephemeral: true });
    const lines = await Promise.all(rows.map(async (r, i) => {
      const user = await interaction.client.users.fetch(r.user_id).catch(() => null);
      const medals = ['🥇','🥈','🥉'];
      const prefix = medals[i] || `**#${i+1}**`;
      return `${prefix} ${user ? user.tag : `<@${r.user_id}>`} — **${r.total} ${currency}**`;
    }));
    const embed = new EmbedBuilder().setColor(0xf1c40f).setTitle(`💰 ${interaction.guild.name} Leaderboard`).setDescription(lines.join('\n'));
    await interaction.reply({ embeds: [embed] });
  },
};
