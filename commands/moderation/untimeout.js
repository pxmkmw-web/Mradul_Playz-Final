const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { checkBotPermissions, checkRoleHierarchy, errorEmbed, successEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('untimeout')
    .setDescription('Remove a timeout from a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName('user').setDescription('The member to remove timeout from').setRequired(true)),

  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const targetMember = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!targetMember) {
      return interaction.reply({ embeds: [errorEmbed('That user is not in this server.')], ephemeral: true });
    }

    const hierarchyError = checkRoleHierarchy(interaction, targetMember);
    if (hierarchyError) return interaction.reply({ embeds: [errorEmbed(hierarchyError)], ephemeral: true });

    const botError = checkBotPermissions(interaction, ['ModerateMembers'], targetMember);
    if (botError) return interaction.reply({ embeds: [errorEmbed(botError)], ephemeral: true });

    if (!targetMember.isCommunicationDisabled()) {
      return interaction.reply({ embeds: [errorEmbed('That user is not currently timed out.')], ephemeral: true });
    }

    try {
      await targetMember.timeout(null);
      await interaction.reply({ embeds: [successEmbed(`Removed timeout from **${target.tag}**.`)] });
    } catch (err) {
      console.error(err);
      await interaction.reply({ embeds: [errorEmbed('Something went wrong removing the timeout.')], ephemeral: true });
    }
  },
};
