const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db } = require('../../database/db');
const { errorEmbed, successEmbed } = require('../../utils/permissions');
const { autoDeleteReply } = require('../../utils/autoDelete');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('autorole')
    .setDescription('Manage roles automatically given to new human members')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((s) => s.setName('add').setDescription('Add a role to auto-assign to new members').addRoleOption((o) => o.setName('role').setDescription('The role').setRequired(true)))
    .addSubcommand((s) => s.setName('remove').setDescription('Stop auto-assigning a role').addRoleOption((o) => o.setName('role').setDescription('The role').setRequired(true)))
    .addSubcommand((s) => s.setName('list').setDescription('List all configured autoroles')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'add') {
      const role = interaction.options.getRole('role');
      const botMember = interaction.guild.members.me;
      if (botMember.roles.highest.position <= role.position) {
        return interaction.reply({ embeds: [errorEmbed("That role is higher than or equal to my highest role — I won't be able to assign it.")], ephemeral: true });
      }
      db.prepare('INSERT OR IGNORE INTO autoroles (guild_id, role_id) VALUES (?, ?)').run(guildId, role.id);
      return autoDeleteReply(interaction, { embeds: [successEmbed(`New members will automatically receive the ${role} role when they join the server.`)] });
    }

    if (sub === 'remove') {
      const role = interaction.options.getRole('role');
      const result = db.prepare('DELETE FROM autoroles WHERE guild_id = ? AND role_id = ?').run(guildId, role.id);
      if (!result.changes) return interaction.reply({ embeds: [errorEmbed(`${role} isn't currently configured as an autorole.`)], ephemeral: true });
      return autoDeleteReply(interaction, { embeds: [successEmbed(`${role} has been removed from the autorole list.`)] });
    }

    if (sub === 'list') {
      const rows = db.prepare('SELECT role_id FROM autoroles WHERE guild_id = ?').all(guildId);
      if (!rows.length) return interaction.reply({ embeds: [errorEmbed('No autoroles have been set up yet.')], ephemeral: true });
      return interaction.reply({ embeds: [successEmbed(rows.map((r) => `<@&${r.role_id}>`).join('\n'))], ephemeral: true });
    }
  },
};
