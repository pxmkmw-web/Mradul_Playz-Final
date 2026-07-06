const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('createpanel')
    .setDescription('Create a new ticket panel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption((opt) => opt.setName('name').setDescription('A short internal name for this panel (e.g. "support")').setRequired(true).setMaxLength(50)),

  async execute(interaction) {
    const name = interaction.options.getString('name').trim().toLowerCase();
    const existing = db.prepare('SELECT 1 FROM ticket_panels WHERE guild_id = ? AND name = ?').get(interaction.guild.id, name);
    if (existing) {
      return interaction.reply({ embeds: [errorEmbed(`A panel named \`${name}\` already exists. Pick another name, or edit it with \`/panel setmessage\` and \`/panel buttons\`.`)], ephemeral: true });
    }
    db.prepare('INSERT INTO ticket_panels (guild_id, name) VALUES (?, ?)').run(interaction.guild.id, name);
    return interaction.reply({ embeds: [successEmbed(`Panel \`${name}\` created.`)] });
  },
};
