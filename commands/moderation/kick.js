const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { checkBotPermissions, checkRoleHierarchy, errorEmbed, successEmbed } = require('../../utils/permissions');
const { sendModLog } = require('../../utils/logger');

module.exports = {
  data: new SlashCommandBuilder().setName('kick').setDescription('Kick a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(o => o.setName('user').setDescription('Member to kick').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)),
  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const targetMember = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!targetMember) return interaction.reply({ embeds: [errorEmbed('That user is not in this server.')], ephemeral: true });
    const err1 = checkRoleHierarchy(interaction, targetMember);
    if (err1) return interaction.reply({ embeds: [errorEmbed(err1)], ephemeral: true });
    const err2 = checkBotPermissions(interaction, ['KickMembers'], targetMember);
    if (err2) return interaction.reply({ embeds: [errorEmbed(err2)], ephemeral: true });
    await targetMember.send(`You were kicked from **${interaction.guild.name}**. Reason: ${reason}`).catch(() => {});
    await targetMember.kick(reason);
    await interaction.reply({ embeds: [successEmbed(`**${target.tag}** was kicked. Reason: ${reason}`)] });
    const embed = new EmbedBuilder().setColor(0xed4245).setTitle('👢 Member Kicked')
      .addFields({ name: 'User', value: `${target.tag} (${target.id})`, inline: true }, { name: 'Moderator', value: interaction.user.tag, inline: true }, { name: 'Reason', value: reason })
      .setTimestamp();
    await sendModLog(interaction.client, interaction.guild.id, embed);
  },
};
