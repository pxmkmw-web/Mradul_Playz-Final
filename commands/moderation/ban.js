const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { checkBotPermissions, checkRoleHierarchy, errorEmbed, successEmbed } = require('../../utils/permissions');
const { sendModLog } = require('../../utils/logger');

module.exports = {
  data: new SlashCommandBuilder().setName('ban').setDescription('Ban a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(o => o.setName('user').setDescription('Member to ban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false))
    .addIntegerOption(o => o.setName('delete_days').setDescription('Days of messages to delete (0-7)').setMinValue(0).setMaxValue(7).setRequired(false)),
  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const deleteDays = interaction.options.getInteger('delete_days') || 0;
    const targetMember = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (targetMember) {
      const err1 = checkRoleHierarchy(interaction, targetMember);
      if (err1) return interaction.reply({ embeds: [errorEmbed(err1)], ephemeral: true });
      const err2 = checkBotPermissions(interaction, ['BanMembers'], targetMember);
      if (err2) return interaction.reply({ embeds: [errorEmbed(err2)], ephemeral: true });
      await targetMember.send(`You were banned from **${interaction.guild.name}**. Reason: ${reason}`).catch(() => {});
    }
    await interaction.guild.members.ban(target.id, { deleteMessageSeconds: deleteDays * 86400, reason });
    await interaction.reply({ embeds: [successEmbed(`**${target.tag}** was banned. Reason: ${reason}`)] });
    const embed = new EmbedBuilder().setColor(0xed4245).setTitle('🔨 Member Banned')
      .addFields({ name: 'User', value: `${target.tag} (${target.id})`, inline: true }, { name: 'Moderator', value: interaction.user.tag, inline: true }, { name: 'Reason', value: reason })
      .setTimestamp();
    await sendModLog(interaction.client, interaction.guild.id, embed);
  },
};
