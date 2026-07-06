const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unlock')
    .setDescription('Unlock a previously locked channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((opt) => opt.setName('channel').setDescription('Defaults to this channel').addChannelTypes(ChannelType.GuildText).setRequired(false)),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel') || interaction.channel;

    const allow = {
      SendMessages: null,
      SendMessagesInThreads: null,
      CreatePublicThreads: null,
      CreatePrivateThreads: null,
    };
    if (PermissionFlagsBits.SendVoiceMessages) allow.SendVoiceMessages = null;

    try {
      await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, allow);
    } catch (err) {
      return interaction.reply({ embeds: [errorEmbed("I couldn't edit that channel's permissions — check my Manage Channels/Roles permission.")], ephemeral: true });
    }

    return interaction.reply({ embeds: [successEmbed(`🔓 ${channel} is unlocked — back to normal.`)] });
  },
};
