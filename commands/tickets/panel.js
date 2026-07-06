const {
  SlashCommandBuilder, PermissionFlagsBits, ModalBuilder, TextInputBuilder,
  TextInputStyle, ActionRowBuilder, EmbedBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

const STYLE_CHOICES = [
  { name: 'Blurple', value: 'Primary' },
  { name: 'Grey', value: 'Secondary' },
  { name: 'Green', value: 'Success' },
  { name: 'Red', value: 'Danger' },
];
const STYLE_MAP = { Primary: ButtonStyle.Primary, Secondary: ButtonStyle.Secondary, Success: ButtonStyle.Success, Danger: ButtonStyle.Danger };

function getPanel(guildId, name) {
  return db.prepare('SELECT * FROM ticket_panels WHERE guild_id = ? AND name = ?').get(guildId, name);
}

/** Builds the embed + button rows for a panel from its stored config. */
function buildPanelPayload(guildId, panel) {
  const embed = new EmbedBuilder().setColor(parseInt(panel.color || '5865f2', 16));
  if (panel.title) embed.setTitle(panel.title);
  embed.setDescription(panel.description || 'Click a button below to open a ticket.');
  if (panel.thumbnail_url) embed.setThumbnail(panel.thumbnail_url);
  if (panel.footer) embed.setFooter({ text: panel.footer });

  const buttonRows = db.prepare('SELECT * FROM panel_buttons WHERE guild_id = ? AND panel_name = ? ORDER BY position ASC').all(guildId, panel.name);
  const rows = [];
  for (let i = 0; i < buttonRows.length; i += 5) {
    const chunk = buttonRows.slice(i, i + 5).map((b) => {
      const btn = new ButtonBuilder().setCustomId(`ticket_panel_btn_${b.id}`).setLabel(b.label).setStyle(STYLE_MAP[b.style] || ButtonStyle.Primary);
      if (b.emoji) btn.setEmoji(b.emoji);
      return btn;
    });
    rows.push(new ActionRowBuilder().addComponents(chunk));
  }

  return { content: panel.message_before || undefined, embeds: [embed], components: rows };
}

const data = new SlashCommandBuilder()
  .setName('panel')
  .setDescription('Configure a ticket panel')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
  .addSubcommand((sub) =>
    sub.setName('setmessage').setDescription('Set the embed content for a panel').addStringOption((opt) => opt.setName('name').setDescription('Panel name').setRequired(true))
  )
  .addSubcommand((sub) => {
    sub.setName('buttons').setDescription('Add up to 5 buttons to a panel (run again for up to 10 total)').addStringOption((opt) => opt.setName('name').setDescription('Panel name').setRequired(true));
    for (let i = 1; i <= 5; i++) {
      sub.addStringOption((opt) => opt.setName(`button${i}`).setDescription(`Button ${i} label${i > 1 ? ' (optional)' : ''}`).setRequired(i === 1).setMaxLength(80));
      sub.addStringOption((opt) => opt.setName(`emoji${i}`).setDescription(`Button ${i} emoji (optional)`).setRequired(false));
      sub.addStringOption((opt) => opt.setName(`color${i}`).setDescription(`Button ${i} color (optional, defaults to Blurple)`).setRequired(false).addChoices(...STYLE_CHOICES));
    }
    return sub;
  })
  .addSubcommand((sub) => sub.setName('clearbuttons').setDescription('Remove all buttons from a panel').addStringOption((opt) => opt.setName('name').setDescription('Panel name').setRequired(true)))
  .addSubcommand((sub) => sub.setName('refresh').setDescription('Re-render an already-sent panel with its latest config').addStringOption((opt) => opt.setName('name').setDescription('Panel name').setRequired(true)));

module.exports = {
  data,
  buildPanelPayload,
  getPanel,

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const name = interaction.options.getString('name').trim().toLowerCase();
    const guildId = interaction.guild.id;
    const panel = getPanel(guildId, name);

    if (!panel) {
      return interaction.reply({ embeds: [errorEmbed(`No panel named \`${name}\`. Create one first with \`/createpanel name:${name}\`.`)], ephemeral: true });
    }

    if (sub === 'setmessage') {
      const modal = new ModalBuilder().setCustomId(`panel_setmessage_${name}`).setTitle(`Panel: ${name}`.slice(0, 45));
      const fields = [
        { id: 'msgBefore', label: 'Message before the embed (optional)', required: false, value: panel.message_before },
        { id: 'title', label: 'Embed title', required: false, value: panel.title },
        { id: 'description', label: 'Embed description', required: false, value: panel.description, style: TextInputStyle.Paragraph },
        { id: 'thumbnail', label: 'Thumbnail image URL (optional)', required: false, value: panel.thumbnail_url },
        { id: 'footer', label: 'Footer text (optional)', required: false, value: panel.footer },
      ];
      for (const f of fields) {
        const input = new TextInputBuilder().setCustomId(f.id).setLabel(f.label).setStyle(f.style || TextInputStyle.Short).setRequired(f.required).setMaxLength(f.id === 'description' ? 2000 : 200);
        if (f.value) input.setValue(String(f.value).slice(0, f.id === 'description' ? 2000 : 200));
        modal.addComponents(new ActionRowBuilder().addComponents(input));
      }
      return interaction.showModal(modal);
    }

    if (sub === 'buttons') {
      const existingCount = db.prepare('SELECT COUNT(*) as c FROM panel_buttons WHERE guild_id = ? AND panel_name = ?').get(guildId, name).c;
      const newLabels = [];
      for (let i = 1; i <= 5; i++) {
        const label = interaction.options.getString(`button${i}`);
        if (label) newLabels.push({ label, emoji: interaction.options.getString(`emoji${i}`), style: interaction.options.getString(`color${i}`) || 'Primary' });
      }
      if (existingCount + newLabels.length > 10) {
        return interaction.reply({ embeds: [errorEmbed(`Adding those buttons would bring this panel up to ${existingCount + newLabels.length} buttons. The maximum allowed is 10, and it already has ${existingCount}.`)], ephemeral: true });
      }
      let pos = existingCount;
      for (const b of newLabels) {
        db.prepare('INSERT INTO panel_buttons (guild_id, panel_name, position, label, emoji, style) VALUES (?, ?, ?, ?, ?, ?)').run(guildId, name, pos++, b.label, b.emoji, b.style);
      }
      return interaction.reply({ embeds: [successEmbed(`Added ${newLabels.length} button(s) to \`${name}\` (${pos} total). Run \`/send panel name:${name}\` to post it, or \`/panel refresh name:${name}\` if it's already live.`)] });
    }

    if (sub === 'clearbuttons') {
      db.prepare('DELETE FROM panel_buttons WHERE guild_id = ? AND panel_name = ?').run(guildId, name);
      return interaction.reply({ embeds: [successEmbed(`Cleared all buttons from \`${name}\`. Run \`/panel refresh\` if it's already posted.`)] });
    }

    if (sub === 'refresh') {
      if (!panel.channel_id || !panel.message_id) {
        return interaction.reply({ embeds: [errorEmbed(`\`${name}\` hasn't been sent anywhere yet — use \`/send panel name:${name}\` first.`)], ephemeral: true });
      }
      const channel = interaction.guild.channels.cache.get(panel.channel_id);
      const msg = channel ? await channel.messages.fetch(panel.message_id).catch(() => null) : null;
      if (!msg) {
        return interaction.reply({ embeds: [errorEmbed(`Couldn't find the panel's message — it may have been deleted. Send it again with \`/send panel name:${name}\`.`)], ephemeral: true });
      }
      const payload = buildPanelPayload(guildId, panel);
      await msg.edit({ embeds: payload.embeds, components: payload.components });
      return interaction.reply({ embeds: [successEmbed(`Refreshed \`${name}\` in ${channel}.`)] });
    }
  },
};
