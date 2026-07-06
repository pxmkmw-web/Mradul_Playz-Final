const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db } = require('../../database/db');
const { errorEmbed, successEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('selfrole')
    .setDescription('Add or remove a self-assignable role from yourself')
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Give yourself a self-assignable role')
        .addRoleOption((opt) => opt.setName('role').setDescription('The role to assign').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a self-assignable role from yourself')
        .addRoleOption((opt) => opt.setName('role').setDescription('The role to remove').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('register')
        .setDescription('Register a role as self-assignable (ManageRoles required)')
        .addRoleOption((opt) => opt.setName('role').setDescription('The role to register').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('unregister')
        .setDescription('Unregister a self-assignable role (ManageRoles required)')
        .addRoleOption((opt) => opt.setName('role').setDescription('The role to unregister').setRequired(true))
    )
    .addSubcommand((sub) => sub.setName('list').setDescription('List all self-assignable roles')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'register') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
        return interaction.reply({ embeds: [errorEmbed('You need the Manage Roles permission to register self-assignable roles.')], ephemeral: true });
      }
      const role = interaction.options.getRole('role');
      try {
        db.prepare('INSERT INTO self_roles (guild_id, role_id) VALUES (?, ?)').run(guildId, role.id);
        return interaction.reply({ embeds: [successEmbed(`${role} can now be assigned by members themselves.`)] });
      } catch {
        return interaction.reply({ embeds: [errorEmbed(`${role} is already available as a self-assignable role.`)], ephemeral: true });
      }
    }

    if (sub === 'unregister') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
        return interaction.reply({ embeds: [errorEmbed('You need the Manage Roles permission to remove self-assignable roles.')], ephemeral: true });
      }
      const role = interaction.options.getRole('role');
      const result = db.prepare('DELETE FROM self_roles WHERE guild_id = ? AND role_id = ?').run(guildId, role.id);
      if (result.changes === 0) return interaction.reply({ embeds: [errorEmbed("That role isn't registered as self-assignable.")], ephemeral: true });
      return interaction.reply({ embeds: [successEmbed(`${role} has been removed from the self-assignable roles list.`)] });
    }

    if (sub === 'list') {
      const rows = db.prepare('SELECT role_id FROM self_roles WHERE guild_id = ?').all(guildId);
      if (rows.length === 0) return interaction.reply({ content: 'No self-assignable roles have been configured yet.', ephemeral: true });
      return interaction.reply({ content: `Self-assignable roles:\n${rows.map((r) => `<@&${r.role_id}>`).join(', ')}`, ephemeral: true });
    }

    const role = interaction.options.getRole('role');
    const isAllowed = db.prepare('SELECT 1 FROM self_roles WHERE guild_id = ? AND role_id = ?').get(guildId, role.id);
    if (!isAllowed) return interaction.reply({ embeds: [errorEmbed("That role isn't available as a self-assignable role.")], ephemeral: true });

    const member = interaction.member;
    if (sub === 'add') {
      if (member.roles.cache.has(role.id)) return interaction.reply({ embeds: [errorEmbed(`You already have the ${role} role.`)], ephemeral: true });
      await member.roles.add(role);
      return interaction.reply({ embeds: [successEmbed(`The ${role} role has been added to you.`)], ephemeral: true });
    }

    if (sub === 'remove') {
      if (!member.roles.cache.has(role.id)) return interaction.reply({ embeds: [errorEmbed("You don't have that role.")], ephemeral: true });
      await member.roles.remove(role);
      return interaction.reply({ embeds: [successEmbed(`The ${role} role has been removed from you.`)], ephemeral: true });
    }
  },
};
