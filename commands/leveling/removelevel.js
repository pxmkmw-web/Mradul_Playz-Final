const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db, xpForLevel } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder().setName('removelevel').setDescription('Remove levels from a user')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addIntegerOption(o => o.setName('levels').setDescription('Levels to remove').setMinValue(1).setRequired(true)),
  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const remove = interaction.options.getInteger('levels');
    const guildId = interaction.guild.id;
    const row = db.prepare('SELECT * FROM levels WHERE guild_id = ? AND user_id = ?').get(guildId, target.id);
    if (!row || !row.level) return interaction.reply({ embeds: [errorEmbed('That user has no levels.')], ephemeral: true });
    const newLevel = Math.max(0, (row.level || 0) - remove);
    const newXp = xpForLevel(newLevel);
    db.prepare('UPDATE levels SET xp = ?, level = ? WHERE guild_id = ? AND user_id = ?').run(newXp, newLevel, guildId, target.id);
    await interaction.reply({ embeds: [successEmbed(`Removed **${remove}** level(s) from **${target.tag}**. Now Level **${newLevel}**.`)] });
  },
};
