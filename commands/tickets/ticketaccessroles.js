const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed } = require('../../utils/permissions');

const data = new SlashCommandBuilder()
  .setName('ticketaccessroles')
  .setDescription('Set which roles can access tickets (up to 10)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels);

for (let i = 1; i <= 10; i++) {
  data.addRoleOption((opt) =>
    opt.setName(`role${i}`).setDescription(`Access role #${i}${i === 1 ? '' : ' (optional)'}`).setRequired(i === 1)
  );
}

module.exports = {
  data,
  async execute(interaction) {
    const roles = [];
    for (let i = 1; i <= 10; i++) {
      const role = interaction.options.getRole(`role${i}`);
      if (role) roles.push(role.id);
    }

    db.prepare(
      'INSERT INTO ticket_config (guild_id, access_roles) VALUES (?, ?) ' +
        'ON CONFLICT(guild_id) DO UPDATE SET access_roles = excluded.access_roles'
    ).run(interaction.guild.id, JSON.stringify(roles));

    const list = roles.map((rid) => `<@&${rid}>`).join(', ');
    return interaction.reply({
      embeds: [successEmbed(`Ticket access roles have been updated: ${list}\n\nMembers with these roles, along with the ticket creator, will automatically have access to every ticket.`)],
      ephemeral: true,
    });
  },
};
