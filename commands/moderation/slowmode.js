const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { checkBotPermissions, errorEmbed, successEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Set slowmode for this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption((opt) =>
      opt
        .setName('seconds')
        .setDescription('Slowmode delay in seconds (0 to disable, max 21600)')
        .setMinValue(0)
        .setMaxValue(21600)
        .setRequired(true)
    ),

  async execute(interaction) {
    const seconds = interaction.options.getInteger('seconds');

    if (interaction.channel.type !== ChannelType.GuildText && interaction.channel.type !== ChannelType.GuildAnnouncement) {
      return interaction.reply({ embeds: [errorEmbed('Slowmode can only be set in text channels.')], ephemeral: true });
    }

    const botError = checkBotPermissions(interaction, ['ManageChannels']);
    if (botError) return interaction.reply({ embeds: [errorEmbed(botError)], ephemeral: true });

    try {
      await interaction.channel.setRateLimitPerUser(seconds);
      await interaction.reply({
        embeds: [
          successEmbed(
            seconds === 0 ? 'Slowmode disabled for this channel.' : `Slowmode set to ${seconds} second(s) in this channel.`
          ),
        ],
      });
    } catch (err) {
      console.error(err);
      await interaction.reply({ embeds: [errorEmbed('Failed to set slowmode.')], ephemeral: true });
    }
  },
};
