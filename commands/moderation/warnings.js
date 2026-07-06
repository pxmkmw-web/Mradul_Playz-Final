const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { db } = require('../../database/db');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('View warnings for a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName('user').setDescription('The member to check').setRequired(true)),

  async execute(interaction) {
    const target = interaction.options.getUser('user');

    const rows = db
      .prepare('SELECT * FROM warnings WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC')
      .all(interaction.guild.id, target.id);

    if (rows.length === 0) {
      return interaction.reply({ content: `**${target.tag}** has no warnings.`, ephemeral: true });
    }

    const embed = new EmbedBuilder()
      .setColor(0xfee75c)
      .setTitle(`Warnings for ${target.tag}`)
      .setDescription(
        rows
          .map(
            (w, i) =>
              `**${i + 1}.** ${w.reason}\n— by <@${w.moderator_id}> on <t:${Math.floor(w.created_at / 1000)}:short>`
          )
          .join('\n\n')
      )
      .setFooter({ text: `Total warnings: ${rows.length}` });

    await interaction.reply({ embeds: [embed] });
  },
};
