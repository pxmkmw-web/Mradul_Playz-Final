const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setannounce')
    .setDescription('Turn a channel into an announcement channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((opt) => opt.setName('channel').setDescription('The channel to convert').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel');

    if (channel.type !== ChannelType.GuildAnnouncement) {
      try {
        await channel.setType(ChannelType.GuildAnnouncement);
      } catch (err) {
        return interaction.reply({ embeds: [errorEmbed("Couldn't convert that channel — announcement channels aren't available on every server tier, or I'm missing Manage Channels.")], ephemeral: true });
      }
    }

    db.prepare('INSERT INTO guild_config (guild_id, announce_channel) VALUES (?, ?) ON CONFLICT(guild_id) DO UPDATE SET announce_channel = excluded.announce_channel').run(interaction.guild.id, channel.id);

    return interaction.reply({ embeds: [successEmbed(`${channel} has been set as the announcement channel for this server.`)] });
  },
};
