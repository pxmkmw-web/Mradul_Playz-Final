const {
  SlashCommandBuilder, PermissionFlagsBits, ChannelType,
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const { db, getTicketConfig } = require('../../database/db');
const { errorEmbed, successEmbed } = require('../../utils/permissions');
const { isTicketStaff, getTicketByChannel, closeTicketChannel } = require('../../utils/tickets');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Manage the ticket system')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommand((sub) =>
      sub
        .setName('category')
        .setDescription('Set the category new tickets will be created under')
        .addChannelOption((opt) => opt.setName('id').setDescription('The category to create tickets in').addChannelTypes(ChannelType.GuildCategory).setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('categorydelete')
        .setDescription('Unset the configured ticket category')
        .addChannelOption((opt) => opt.setName('id').setDescription('The category currently configured').addChannelTypes(ChannelType.GuildCategory).setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Add a member to this ticket')
        .addUserOption((opt) => opt.setName('member').setDescription('The member to add').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a member from this ticket')
        .addUserOption((opt) => opt.setName('member').setDescription('The member to remove').setRequired(true))
    )
    .addSubcommand((sub) => sub.setName('claim').setDescription('Claim this ticket'))
    .addSubcommand((sub) =>
      sub
        .setName('close')
        .setDescription('Immediately close this ticket')
        .addStringOption((opt) => opt.setName('reason').setDescription('Reason for closing').setRequired(false).setMaxLength(200))
    )
    .addSubcommand((sub) =>
      sub
        .setName('closerequest')
        .setDescription('Ask the ticket creator to confirm closing this ticket')
        .addStringOption((opt) => opt.setName('reason').setDescription('Reason for closing').setRequired(false).setMaxLength(200))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    // ── CATEGORY ──────────────────────────────────────────────────────
    if (sub === 'category') {
      const category = interaction.options.getChannel('id');
      db.prepare(
        'INSERT INTO ticket_config (guild_id, category_id) VALUES (?, ?) ON CONFLICT(guild_id) DO UPDATE SET category_id = excluded.category_id'
      ).run(guildId, category.id);
      return interaction.reply({ embeds: [successEmbed(`New tickets will now be created under ${category.name}.`)], ephemeral: true });
    }

    // ── CATEGORYDELETE ───────────────────────────────────────────────
    if (sub === 'categorydelete') {
      const category = interaction.options.getChannel('id');
      const cfg = getTicketConfig(guildId);
      if (cfg.category_id !== category.id) {
        return interaction.reply({ embeds: [errorEmbed(`${category.name} isn't the ticket category that's currently configured.`)], ephemeral: true });
      }
      db.prepare('UPDATE ticket_config SET category_id = NULL WHERE guild_id = ?').run(guildId);
      return interaction.reply({ embeds: [successEmbed(`${category.name} has been removed as the ticket category. Set a new category before creating more tickets.`)], ephemeral: true });
    }

    // ── Everything below requires this to be an active ticket channel ──
    const ticket = getTicketByChannel(interaction.channel.id);
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('This command can only be used inside a ticket channel.')], ephemeral: true });
    }

    const cfg = getTicketConfig(guildId);
    const staff = isTicketStaff(interaction.member, cfg);

    // ── ADD MEMBER ───────────────────────────────────────────────────
    if (sub === 'add') {
      if (!staff) return interaction.reply({ embeds: [errorEmbed('Only ticket staff members can add users to a ticket.')], ephemeral: true });
      const member = interaction.options.getUser('member');
      await interaction.channel.permissionOverwrites.edit(member.id, {
        ViewChannel: true, SendMessages: true, ReadMessageHistory: true,
      });
      return interaction.reply({ embeds: [successEmbed(`${member} has been added to this ticket.`)] });
    }

    // ── REMOVE MEMBER ────────────────────────────────────────────────
    if (sub === 'remove') {
      if (!staff) return interaction.reply({ embeds: [errorEmbed('Only ticket staff members can remove users from a ticket.')], ephemeral: true });
      const member = interaction.options.getUser('member');
      if (member.id === ticket.owner_id) {
        return interaction.reply({ embeds: [errorEmbed("You can't remove the ticket creator. Use `/ticket close` instead.")], ephemeral: true });
      }
      await interaction.channel.permissionOverwrites.delete(member.id).catch(() => {});
      return interaction.reply({ embeds: [successEmbed(`${member} has been removed from this ticket.`)] });
    }

    // ── CLAIM ────────────────────────────────────────────────────────
    if (sub === 'claim') {
      if (!staff) return interaction.reply({ embeds: [errorEmbed('Only ticket staff members can claim tickets.')], ephemeral: true });
      if (ticket.claimed_by && ticket.claimed_by !== interaction.user.id) {
        return interaction.reply({ embeds: [errorEmbed(`This ticket has already been claimed by <@${ticket.claimed_by}>.`)], ephemeral: true });
      }
      db.prepare('UPDATE tickets SET claimed_by = ? WHERE id = ?').run(interaction.user.id, ticket.id);
      return interaction.reply({ embeds: [successEmbed(`🙋 ${interaction.user} has claimed this ticket.`)] });
    }

    // ── CLOSE ────────────────────────────────────────────────────────
    if (sub === 'close') {
      if (!staff) return interaction.reply({ embeds: [errorEmbed('Only ticket staff members can close tickets.')], ephemeral: true });
      const reason = interaction.options.getString('reason') || 'No reason provided';
      await interaction.reply({ embeds: [successEmbed('This ticket is now being closed...')] });
      return closeTicketChannel(interaction.channel, ticket, reason, interaction.user);
    }

    // ── CLOSEREQUEST ─────────────────────────────────────────────────
    if (sub === 'closerequest') {
      if (!staff) return interaction.reply({ embeds: [errorEmbed('Only ticket staff members can request to close a ticket.')], ephemeral: true });
      const reason = interaction.options.getString('reason') || 'No reason provided';
      db.prepare('UPDATE tickets SET close_request_reason = ? WHERE id = ?').run(reason, ticket.id);

      const embed = new EmbedBuilder()
        .setColor(0xfee75c)
        .setTitle('🔔 Close Request')
        .setDescription(`${interaction.user} would like to close this ticket.\n\n**Reason:** ${reason}\n\n<@${ticket.owner_id}>, please confirm below.`)
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`ticket_closereq_confirm_${ticket.id}`).setLabel('Confirm Close').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`ticket_closereq_deny_${ticket.id}`).setLabel('Keep Open').setStyle(ButtonStyle.Secondary)
      );

      return interaction.reply({ content: `<@${ticket.owner_id}>`, embeds: [embed], components: [row] });
    }
  },
};
