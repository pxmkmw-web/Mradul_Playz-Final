const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ms = require('ms');
const { db } = require('../../database/db');
const { errorEmbed, successEmbed } = require('../../utils/permissions');
const { autoDeleteReply } = require('../../utils/autoDelete');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('role')
    .setDescription('Manage member roles')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((s) =>
      s
        .setName('add')
        .setDescription('Give a member a role, optionally just temporarily')
        .addUserOption((o) => o.setName('user').setDescription('The member').setRequired(true))
        .addRoleOption((o) => o.setName('role').setDescription('The role to give').setRequired(true))
        .addStringOption((o) => o.setName('time').setDescription('Optional duration e.g. 10m, 1h, 7d — removed automatically after').setRequired(false))
    )
    .addSubcommand((s) =>
      s
        .setName('create')
        .setDescription('Create a new role')
        .addStringOption((o) => o.setName('name').setDescription('Role name').setRequired(true))
        .addStringOption((o) => o.setName('color').setDescription('Hex color, e.g. #5865F2').setRequired(false))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'add') {
      const target = interaction.options.getUser('user');
      const role = interaction.options.getRole('role');
      const timeStr = interaction.options.getString('time');

      const member = await interaction.guild.members.fetch(target.id).catch(() => null);
      if (!member) return interaction.reply({ embeds: [errorEmbed("I couldn't find that user in this server.")], ephemeral: true });

      const hierarchyCheck =
        interaction.user.id !== interaction.guild.ownerId && interaction.member.roles.highest.position <= role.position
          ? "You can't assign a role that's higher than or equal to your own highest role."
          : null;
      if (hierarchyCheck) return interaction.reply({ embeds: [errorEmbed(hierarchyCheck)], ephemeral: true });
      if (interaction.guild.members.me.roles.highest.position <= role.position) {
        return interaction.reply({ embeds: [errorEmbed("That role is higher than or equal to my highest role — I can't assign it.")], ephemeral: true });
      }

      let durationMs = null;
      if (timeStr) {
        durationMs = ms(timeStr);
        if (!durationMs || durationMs <= 0) return interaction.reply({ embeds: [errorEmbed(`That isn't a valid duration. Try something like "10m", "1h", or "7d".`)], ephemeral: true });
      }

      await member.roles.add(role).catch(() => {});

      if (durationMs) {
        db.prepare('INSERT INTO temp_roles (guild_id, user_id, role_id, expires_at) VALUES (?, ?, ?, ?)').run(guildId, target.id, role.id, Date.now() + durationMs);
        return interaction.reply({ embeds: [successEmbed(`${target} has been given the ${role} role for ${timeStr}. It will be removed automatically when the time is up.`)] });
      }
      return interaction.reply({ embeds: [successEmbed(`Successfully gave ${target} the ${role} role.`)] });
    }

    if (sub === 'create') {
      const name = interaction.options.getString('name').slice(0, 100);
      const colorInput = interaction.options.getString('color');
      let color = undefined;
      if (colorInput) {
        const hex = colorInput.replace('#', '');
        if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
          return interaction.reply({ embeds: [errorEmbed(`That color isn't valid. Please use a 6-digit hex code, such as "#5865F2".`)], ephemeral: true });
        }
        color = parseInt(hex, 16);
      }
      const role = await interaction.guild.roles.create({ name, color, reason: `Created by ${interaction.user.tag} via /role create` });
      return autoDeleteReply(interaction, { embeds: [successEmbed(`The ${role} role has been created successfully.`)] });
    }
  },
};
