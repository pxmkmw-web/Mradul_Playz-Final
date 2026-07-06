const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { db, xpForLevel } = require('../../database/db');

module.exports = {
  data: new SlashCommandBuilder().setName('rank').setDescription('Check your or another user\'s level')
    .addUserOption(o => o.setName('user').setDescription('User to check').setRequired(false)),
  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;
    const row = db.prepare('SELECT * FROM levels WHERE guild_id = ? AND user_id = ?').get(interaction.guild.id, target.id);
    const xp = row?.xp || 0;
    const level = row?.level || 0;
    const xpNeeded = xpForLevel(level + 1) - xp;
    const embed = new EmbedBuilder().setColor(0x5865f2).setTitle(`📊 ${target.username}'s Rank`)
      .setThumbnail(target.displayAvatarURL())
      .addFields(
        { name: '⭐ Level', value: `${level}`, inline: true },
        { name: '✨ XP', value: `${xp}`, inline: true },
        { name: '📈 XP to next level', value: `${xpNeeded}`, inline: true }
      );
    await interaction.reply({ embeds: [embed] });
  },
};
