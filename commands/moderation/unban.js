const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { checkBotPermissions, errorEmbed, successEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Unban a user by their ID')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((opt) => opt.setName('user_id').setDescription('The ID of the user to unban').setRequired(true)),

  async execute(interaction) {
    const userId = interaction.options.getString('user_id');

    const botError = checkBotPermissions(interaction, ['BanMembers']);
    if (botError) return interaction.reply({ embeds: [errorEmbed(botError)], ephemeral: true });

    if (!/^\d{17,20}$/.test(userId)) {
      return interaction.reply({ embeds: [errorEmbed('That doesn\'t look like a valid user ID.')], ephemeral: true });
    }

    try {
      const banList = await interaction.guild.bans.fetch();
      if (!banList.has(userId)) {
        return interaction.reply({ embeds: [errorEmbed('That user is not banned.')], ephemeral: true });
      }
      await interaction.guild.members.unban(userId);
      await interaction.reply({ embeds: [successEmbed(`Unbanned user with ID \`${userId}\`.`)] });
    } catch (err) {
      console.error(err);
      await interaction.reply({ embeds: [errorEmbed('Something went wrong trying to unban that user.')], ephemeral: true });
    }
  },
};
