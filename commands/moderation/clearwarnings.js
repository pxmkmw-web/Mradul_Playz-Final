const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db } = require('../../database/db');
const { errorEmbed, successEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder().setName('clearwarnings').setDescription('Clear all warnings for a user')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addUserOption(o => o.setName('user').setDescription('User to clear warnings for').setRequired(true)),
  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const count = db.prepare('SELECT COUNT(*) as c FROM warnings WHERE guild_id = ? AND user_id = ?').get(interaction.guild.id, target.id).c;
    if (!count) return interaction.reply({ embeds: [errorEmbed(`**${target.tag}** has no warnings to clear.`)], ephemeral: true });
    db.prepare('DELETE FROM warnings WHERE guild_id = ? AND user_id = ?').run(interaction.guild.id, target.id);
    await interaction.reply({ embeds: [successEmbed(`Cleared **${count}** warning(s) from **${target.tag}**.`)] });
  },
};
