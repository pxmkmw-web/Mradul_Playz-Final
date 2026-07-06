const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db } = require('../../database/db');
const { errorEmbed, successEmbed } = require('../../utils/permissions');
const { autoDeleteReply } = require('../../utils/autoDelete');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('botautorole')
    .setDescription('Manage roles automatically given to new bots')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((s) => s.setName('add').setDescription('Add a role to auto-assign to new bots').addRoleOption((o) => o.setName('role').setDescription('The role').setRequired(true)))
    .addSubcommand((s) => s.setName('remove').setDescription('Stop auto-assigning a role to bots').addRoleOption((o) => o.setName('role').setDescription('The role').setRequired(true)))
    .addSubcommand((s) => s.setName('list').setDescription('List all configured bot autoroles')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'add') {
      const role = interaction.options.getRole('role');
      const botMember = interaction.guild.members.me;
      if (botMember.roles.highest.position <= role.position) {
        return interaction.reply({ embeds: [errorEmbed("That role is higher than or equal to my highest role — I won't be able to assign it.")], ephemeral: true });
      }
      db.prepare('INSERT OR IGNORE INTO bot_autoroles (guild_id, role_id) VALUES (?, ?)').run(guildId, role.id);
      return autoDeleteReply(interaction, { embeds: [successEmbed(`New bots will automatically receive the ${role} role when they join.`)] });
    }

    if (sub === 'remove') {
      const role = interaction.options.getRole('role');
      const result = db.prepare('DELETE FROM bot_autoroles WHERE guild_id = ? AND role_id = ?').run(guildId, role.id);
      if (!result.changes) return interaction.reply({ embeds: [errorEmbed(`${role} isn't configured as a bot autorole.`)], ephemeral: true });
      return autoDeleteReply(interaction, { embeds: [successEmbed(`${role} will no longer be assigned to new bots.`)] });
    }

    if (sub === 'list') {
      const rows = db.prepare('SELECT role_id FROM bot_autoroles WHERE guild_id = ?').all(guildId);
      if (!rows.length) return interaction.reply({ embeds: [errorEmbed("There aren't any bot autoroles configured yet.")], ephemeral: true });
      return interaction.reply({ embeds: [successEmbed(rows.map((r) => `<@&${r.role_id}>`).join('\n'))], ephemeral: true });
    }
  },
};
