const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { db } = require('../../database/db');
const { checkRoleHierarchy, errorEmbed, successEmbed } = require('../../utils/permissions');
const { sendModLog } = require('../../utils/logger');

module.exports = {
  data: new SlashCommandBuilder().setName('warn').setDescription('Warn a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('user').setDescription('Member to warn').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)),
  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason');
    const targetMember = await interaction.guild.members.fetch(target.id).catch(() => null);
    if (targetMember) {
      const err = checkRoleHierarchy(interaction, targetMember);
      if (err) return interaction.reply({ embeds: [errorEmbed(err)], ephemeral: true });
      await targetMember.send(`⚠️ You were warned in **${interaction.guild.name}**. Reason: ${reason}`).catch(() => {});
    }
    db.prepare('INSERT INTO warnings (guild_id, user_id, moderator_id, reason, created_at) VALUES (?, ?, ?, ?, ?)').run(interaction.guild.id, target.id, interaction.user.id, reason, Date.now());
    await interaction.reply({ embeds: [successEmbed(`**${target.tag}** warned. Reason: ${reason}`)] });
    const embed = new EmbedBuilder().setColor(0xfee75c).setTitle('⚠️ Member Warned')
      .addFields({ name: 'User', value: `${target.tag} (${target.id})`, inline: true }, { name: 'Moderator', value: interaction.user.tag, inline: true }, { name: 'Reason', value: reason })
      .setTimestamp();
    await sendModLog(interaction.client, interaction.guild.id, embed);
  },
};
