const { Events, EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { db } = require('../database/db');
const { successEmbed, errorEmbed } = require('../utils/permissions');
const { createTicket, closeTicketChannel } = require('../utils/tickets');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
   try {

    // ── Modal submit — embed create/edit ────────────────────────────
    if (interaction.isModalSubmit()) {
      const id = interaction.customId;

      if (id.startsWith('embed_create_') || id.startsWith('embed_edit_')) {
        const isEdit = id.startsWith('embed_edit_');
        // customId format: embed_create_<name>__<color>
        const rest = id.replace(isEdit ? 'embed_edit_' : 'embed_create_', '');
        const [name, color] = rest.split('__');
        const guildId = interaction.guild.id;

        const title = interaction.fields.getTextInputValue('title');
        const description = interaction.fields.getTextInputValue('description');
        const author = interaction.fields.getTextInputValue('author') || null;
        const footer = interaction.fields.getTextInputValue('footer') || null;
        const tsRaw = interaction.fields.getTextInputValue('timestamp').toLowerCase();
        const has_timestamp = tsRaw === 'yes' ? 1 : 0;

        if (isEdit) {
          db.prepare('UPDATE saved_embeds SET title=?, description=?, author=?, footer=?, has_timestamp=? WHERE guild_id=? AND name=?')
            .run(title, description, author, footer, has_timestamp, guildId, name);
        } else {
          db.prepare('INSERT INTO saved_embeds (guild_id, name, title, description, author, footer, has_timestamp, color) VALUES (?,?,?,?,?,?,?,?)')
            .run(guildId, name, title, description, author, footer, has_timestamp, color);
        }

        // Build a preview
        const embed = new EmbedBuilder().setColor(parseInt(color, 16));
        if (title) embed.setTitle(title);
        if (description) embed.setDescription(description);
        if (author) embed.setAuthor({ name: author });
        if (footer) embed.setFooter({ text: footer });
        if (has_timestamp) embed.setTimestamp();

        return interaction.reply({
          content: '✅ Your embed has been saved successfully.',
          embeds: [embed],
          ephemeral: true
        });
      }

      // ── Modal submit — panel embed setup ────────────────────────────
      if (id.startsWith('panel_setmessage_')) {
        const name = id.replace('panel_setmessage_', '');
        const guildId = interaction.guild.id;

        const msgBefore = interaction.fields.getTextInputValue('msgBefore').trim() || null;
        const title = interaction.fields.getTextInputValue('title').trim() || null;
        const description = interaction.fields.getTextInputValue('description').trim() || null;
        const thumbnail = interaction.fields.getTextInputValue('thumbnail').trim() || null;
        const footer = interaction.fields.getTextInputValue('footer').trim() || null;

        db.prepare('UPDATE ticket_panels SET message_before = ?, title = ?, description = ?, thumbnail_url = ?, footer = ? WHERE guild_id = ? AND name = ?')
          .run(msgBefore, title, description, thumbnail, footer, guildId, name);

        return interaction.reply({ embeds: [successEmbed(`Panel \`${name}\` updated. Add buttons with \`/panel buttons name:${name}\`, then \`/send panel name:${name}\` (or \`/panel refresh\` if it's already live).`)], ephemeral: true });
      }

      // ── Modal submit — welcome/leave/level-up message editors ───────
      if (id === 'welcomemsg_setmessage' || id === 'leavemsg_setmessage' || id === 'levelmsg_setmessage') {
        const guildId = interaction.guild.id;
        const msgBefore = interaction.fields.getTextInputValue('msgBefore').trim() || null;
        const title = interaction.fields.getTextInputValue('title').trim() || null;
        const description = interaction.fields.getTextInputValue('description').trim() || null;
        const thumbnail = interaction.fields.getTextInputValue('thumbnail').trim() || null;
        const footer = interaction.fields.getTextInputValue('footer').trim() || null;

        const table = id === 'levelmsg_setmessage' ? 'level_config' : 'guild_config';
        const prefix = id === 'welcomemsg_setmessage' ? 'welcome' : id === 'leavemsg_setmessage' ? 'leave' : 'level';
        db.prepare(`INSERT OR IGNORE INTO ${table} (guild_id) VALUES (?)`).run(guildId);
        db.prepare(`UPDATE ${table} SET ${prefix}_before = ?, ${prefix}_title = ?, ${prefix}_message = ?, ${prefix}_thumbnail = ?, ${prefix}_footer = ? WHERE guild_id = ?`)
          .run(msgBefore, title, description, thumbnail, footer, guildId);

        return interaction.reply({ embeds: [successEmbed('Saved successfully! Use the matching "preview" subcommand to see how it looks.')], ephemeral: true });
      }

      return; // unknown modal
    }

    // ── Giveaway enter button ────────────────────────────────────────
    if (interaction.isButton() && interaction.customId.startsWith('giveaway_enter_')) {
      const gwId = parseInt(interaction.customId.split('_')[2]);
      const gw = db.prepare('SELECT * FROM giveaways WHERE id = ?').get(gwId);
      if (!gw || gw.ended) return interaction.reply({ content: '❌ This giveaway has already ended.', ephemeral: true });

      const existing = db.prepare('SELECT 1 FROM giveaway_entries WHERE giveaway_id = ? AND user_id = ?').get(gwId, interaction.user.id);
      if (existing) return interaction.reply({ content: "✅ You're already entered in this giveaway.", ephemeral: true });

      db.prepare('INSERT INTO giveaway_entries (giveaway_id, user_id) VALUES (?, ?)').run(gwId, interaction.user.id);
      const count = db.prepare('SELECT COUNT(*) as c FROM giveaway_entries WHERE giveaway_id = ?').get(gwId).c;

      const msg = await interaction.message.fetch().catch(() => null);
      if (msg) {
        const updated = EmbedBuilder.from(msg.embeds[0]).setFooter({ text: `${count} entries` });
        await msg.edit({
          embeds: [updated],
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`giveaway_enter_${gwId}`).setLabel(`🎉 Enter Giveaway (${count})`).setStyle(ButtonStyle.Success)
          )]
        }).catch(() => {});
      }

      return interaction.reply({ content: `🎉 You're officially entered! Good luck in the giveaway for ${gw.prize}.`, ephemeral: true });
    }

    // ── Ticket: open button (from a panel) ────────────────────────────
    if (interaction.isButton() && interaction.customId.startsWith('ticket_panel_btn_')) {
      const btnId = interaction.customId.replace('ticket_panel_btn_', '');
      const btnRow = db.prepare('SELECT * FROM panel_buttons WHERE id = ?').get(btnId);
      if (!btnRow) {
        return interaction.reply({ embeds: [errorEmbed('This button is no longer available.')], ephemeral: true });
      }
      await interaction.deferReply({ ephemeral: true });
      return createTicket(interaction, btnRow.label);
    }

    // ── Ticket: close-request confirm / deny ─────────────────────────
    if (interaction.isButton() && interaction.customId.startsWith('ticket_closereq_')) {
      const isConfirm = interaction.customId.startsWith('ticket_closereq_confirm_');
      const ticketId = interaction.customId.replace('ticket_closereq_confirm_', '').replace('ticket_closereq_deny_', '');
      const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId);

      if (!ticket) {
        return interaction.reply({ embeds: [errorEmbed('This ticket no longer exists.')], ephemeral: true });
      }
      if (interaction.user.id !== ticket.owner_id) {
        return interaction.reply({ embeds: [errorEmbed('Only the ticket creator can respond to a close request.')], ephemeral: true });
      }

      // Disable the buttons on the original message (guard against an already-modified message)
      const oldRow = interaction.message.components?.[0];
      if (oldRow?.components?.length) {
        const disabledRow = new ActionRowBuilder().addComponents(
          oldRow.components.map((c) => ButtonBuilder.from(c).setDisabled(true))
        );
        await interaction.update({ components: [disabledRow] });
      } else {
        await interaction.deferUpdate();
      }

      if (isConfirm) {
        const reason = ticket.close_request_reason || 'No reason provided';
        return closeTicketChannel(interaction.channel, ticket, reason, interaction.user);
      }
      return interaction.followUp({ embeds: [successEmbed('The close request has been declined. This ticket will remain open.')] });
    }

    // ── Slash commands ───────────────────────────────────────────────
    if (!interaction.isChatInputCommand()) return;
    const command = interaction.client.commands.get(interaction.commandName);
    if (!command) return;
    try {
      await command.execute(interaction);
    } catch (err) {
      console.error(`[ERROR] /${interaction.commandName}:`, err);
      const msg = { content: '⚠️ Something went wrong while processing your request.', ephemeral: true };
      if (interaction.replied || interaction.deferred) await interaction.followUp(msg).catch(() => {});
      else await interaction.reply(msg).catch(() => {});
    }
   } catch (err) {
     console.error('[ERROR] interactionCreate:', err);
     const msg = { content: '⚠️ An unexpected error occurred while handling that interaction.', ephemeral: true };
     if (interaction.replied || interaction.deferred) await interaction.followUp(msg).catch(() => {});
     else await interaction.reply(msg).catch(() => {});
   }
  },
};
