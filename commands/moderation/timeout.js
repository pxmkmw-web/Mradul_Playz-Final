const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const ms = require('ms');
const { checkBotPermissions, checkRoleHierarchy, errorEmbed, successEmbed } = require('../../utils/permissions');
const { sendModLog } = require('../../utils/logger');

module.exports = {
  data: new SlashCommandBuilder().setName('timeout').setDescription('Timeout a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('user').setDescription('Member to timeout').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('Duration e.g. 10m, 1h, 1d').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)),
  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const durationStr = interaction.options.getString('duration');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const durationMs = ms(durationStr);
    if (!durationMs || durationMs <= 0) return interaction.reply({ embeds: [errorEmbed('Invalid duration. Try `10m`, `1h`, `1d`.')], ephemeral: true });
    if (durationMs > 28 * 24 * 60 * 60 * 1000) return interaction.reply({ embeds: [errorEmbed('Timeouts cannot exceed 28 days.')], ephemeral: true });
    const targetMember = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (!targetMember) return interaction.reply({ embeds: [errorEmbed('That user is not in this server.')], ephemeral: true });
    const err1 = checkRoleHierarchy(interaction, targetMember);
    if (err1) return interaction.reply({ embeds: [errorEmbed(err1)], ephemeral: true });
    const err2 = checkBotPermissions(interaction, ['ModerateMembers'], targetMember);
    if (err2) return interaction.reply({ embeds: [errorEmbed(err2)], ephemeral: true });
    await targetMember.timeout(durationMs, reason);
    await interaction.reply({ embeds: [successEmbed(`**${target.tag}** timed out for ${durationStr}. Reason: ${reason}`)] });
    const embed = new EmbedBuilder().setColor(0xfee75c).setTitle('⏱️ Member Timed Out')
      .addFields({ name: 'User', value: `${target.tag} (${target.id})`, inline: true }, { name: 'Moderator', value: interaction.user.tag, inline: true }, { name: 'Duration', value: durationStr, inline: true }, { name: 'Reason', value: reason })
      .setTimestamp();
    await sendModLog(interaction.client, interaction.guild.id, embed);
  },
};
