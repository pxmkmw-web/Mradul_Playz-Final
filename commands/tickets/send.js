const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');
const panelCmd = require('./panel');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('send')
    .setDescription('Send configured content to this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommand((sub) => sub.setName('panel').setDescription('Post a ticket panel here').addStringOption((opt) => opt.setName('name').setDescription('Panel name').setRequired(true))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub !== 'panel') return;

    const name = interaction.options.getString('name').trim().toLowerCase();
    const panel = panelCmd.getPanel(interaction.guild.id, name);
    if (!panel) {
      return interaction.reply({ embeds: [errorEmbed(`No panel named \`${name}\`. Create one first with \`/createpanel name:${name}\`.`)], ephemeral: true });
    }

    const buttonCount = db.prepare('SELECT COUNT(*) as c FROM panel_buttons WHERE guild_id = ? AND panel_name = ?').get(interaction.guild.id, name).c;
    if (!buttonCount) {
      return interaction.reply({ embeds: [errorEmbed(`\`${name}\` has no buttons yet — add some with \`/panel buttons name:${name}\` first.`)], ephemeral: true });
    }

    const payload = panelCmd.buildPanelPayload(interaction.guild.id, panel);
    const sent = await interaction.channel.send({ content: payload.content, embeds: payload.embeds, components: payload.components });

    db.prepare('UPDATE ticket_panels SET channel_id = ?, message_id = ? WHERE guild_id = ? AND name = ?').run(interaction.channel.id, sent.id, interaction.guild.id, name);

    return interaction.reply({ embeds: [successEmbed(`Posted \`${name}\` here. Made a change since? \`/panel refresh name:${name}\` updates it in place.`)], ephemeral: true });
  },
};
