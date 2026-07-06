const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('lock')
    .setDescription('Lock a channel so @everyone cannot send anything in it')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((opt) => opt.setName('channel').setDescription('Defaults to this channel').addChannelTypes(ChannelType.GuildText).setRequired(false)),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel') || interaction.channel;

    const deny = {
      SendMessages: false,
      SendMessagesInThreads: false,
      CreatePublicThreads: false,
      CreatePrivateThreads: false,
    };
    if (PermissionFlagsBits.SendVoiceMessages) deny.SendVoiceMessages = false;

    try {
      await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, deny);
    } catch (err) {
      return interaction.reply({ embeds: [errorEmbed("I couldn't edit that channel's permissions — check my Manage Channels/Roles permission.")], ephemeral: true });
    }

    return interaction.reply({ embeds: [successEmbed(`🔒 ${channel} is locked — nobody can send messages, thread replies, new threads, or voice messages there until it's unlocked.`)] });
  },
};
