const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db } = require('../../database/db');
const { errorEmbed, successEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reactionrole')
    .setDescription('Bind a role to a reaction on a message')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addStringOption((opt) => opt.setName('message_id').setDescription('The ID of the message to watch').setRequired(true))
    .addStringOption((opt) => opt.setName('emoji').setDescription('The emoji to react with').setRequired(true))
    .addRoleOption((opt) => opt.setName('role').setDescription('The role to assign').setRequired(true)),

  async execute(interaction) {
    const messageId = interaction.options.getString('message_id');
    const emoji = interaction.options.getString('emoji');
    const role = interaction.options.getRole('role');
    const botMember = interaction.guild.members.me;

    if (botMember.roles.highest.position <= role.position) {
      return interaction.reply({ embeds: [errorEmbed('That role is higher than or equal to my highest role — I won\'t be able to assign it.')], ephemeral: true });
    }

    const message = await interaction.channel.messages.fetch(messageId).catch(() => null);
    if (!message) {
      return interaction.reply({ embeds: [errorEmbed("I couldn't find that message in this channel. Double-check the message ID and try again.")], ephemeral: true });
    }

    try {
      await message.react(emoji);
    } catch {
      return interaction.reply({ embeds: [errorEmbed('That doesn\'t look like a valid emoji I can react with.')], ephemeral: true });
    }

    db.prepare(
      'INSERT INTO reaction_roles (guild_id, message_id, emoji, role_id) VALUES (?, ?, ?, ?) ' +
        'ON CONFLICT(message_id, emoji) DO UPDATE SET role_id = excluded.role_id'
    ).run(interaction.guild.id, messageId, emoji, role.id);

    await interaction.reply({ embeds: [successEmbed(`Members who react with ${emoji} will now receive the ${role} role automatically.`)], ephemeral: true });
  },
};
