const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');
const { autoDeleteReply } = require('../../utils/autoDelete');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unignore')
    .setDescription("Re-allow the bot's prefix commands in a channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt.setName('channel').setDescription('The channel to un-ignore').addChannelTypes(ChannelType.GuildText).setRequired(true)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel');
    const result = db.prepare('DELETE FROM ignored_channels WHERE guild_id = ? AND channel_id = ?').run(interaction.guild.id, channel.id);
    if (!result.changes) {
      return autoDeleteReply(interaction, { embeds: [errorEmbed(`${channel} wasn't on the ignored list.`)], ephemeral: true });
    }
    return autoDeleteReply(interaction, { embeds: [successEmbed(`Prefix commands are now enabled again in ${channel}.`)] });
  },
};
