const {
  SlashCommandBuilder, PermissionFlagsBits, ModalBuilder,
  TextInputBuilder, TextInputStyle, ActionRowBuilder,
  EmbedBuilder, ChannelType
} = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

function buildEmbedFromRow(row) {
  const embed = new EmbedBuilder().setColor(parseInt(row.color || '5865f2', 16));
  if (row.title) embed.setTitle(row.title);
  if (row.description) embed.setDescription(row.description);
  if (row.author) embed.setAuthor({ name: row.author });
  if (row.footer) embed.setFooter({ text: row.footer });
  if (row.has_timestamp) embed.setTimestamp();
  return embed;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Create and manage saved embeds')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand(sub => sub.setName('create').setDescription('Create a new saved embed')
      .addStringOption(o => o.setName('name').setDescription('Name for this embed').setRequired(true))
      .addStringOption(o => o.setName('color').setDescription('Hex color e.g. ff0000 (default: blurple)').setRequired(false)))
    .addSubcommand(sub => sub.setName('edit').setDescription('Edit an existing saved embed')
      .addStringOption(o => o.setName('name').setDescription('Name of the embed to edit').setRequired(true)))
    .addSubcommand(sub => sub.setName('delete').setDescription('Delete a saved embed')
      .addStringOption(o => o.setName('name').setDescription('Name of the embed to delete').setRequired(true)))
    .addSubcommand(sub => sub.setName('send').setDescription('Send a saved embed to a channel')
      .addStringOption(o => o.setName('name').setDescription('Name of the embed').setRequired(true))
      .addChannelOption(o => o.setName('channel').setDescription('Channel to send to (default: current)').addChannelTypes(ChannelType.GuildText).setRequired(false)))
    .addSubcommand(sub => sub.setName('list').setDescription('List all saved embeds in this server')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    // ── LIST ──────────────────────────────────────────────────────────
    if (sub === 'list') {
      const rows = db.prepare('SELECT name, title FROM saved_embeds WHERE guild_id = ?').all(guildId);
      if (!rows.length) return interaction.reply({ embeds: [errorEmbed('You don\'t have any saved embeds yet. Use "/embed create" to make your first one.')], ephemeral: true });
      const embed = new EmbedBuilder().setColor(0x5865f2).setTitle('📋 Saved Embeds')
        .setDescription(rows.map((r, i) => `**${i+1}.** \`${r.name}\`${r.title ? ` — ${r.title}` : ''}`).join('\n'))
        .setFooter({ text: `${rows.length} embed(s)` });
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // ── DELETE ────────────────────────────────────────────────────────
    if (sub === 'delete') {
      const name = interaction.options.getString('name').toLowerCase().trim();
      const existing = db.prepare('SELECT 1 FROM saved_embeds WHERE guild_id = ? AND name = ?').get(guildId, name);
      if (!existing) return interaction.reply({ embeds: [errorEmbed(`No embed named \`${name}\` found.`)], ephemeral: true });
      db.prepare('DELETE FROM saved_embeds WHERE guild_id = ? AND name = ?').run(guildId, name);
      return interaction.reply({ embeds: [successEmbed(`Deleted embed \`${name}\`.`)], ephemeral: true });
    }

    // ── SEND ──────────────────────────────────────────────────────────
    if (sub === 'send') {
      const name = interaction.options.getString('name').toLowerCase().trim();
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const row = db.prepare('SELECT * FROM saved_embeds WHERE guild_id = ? AND name = ?').get(guildId, name);
      if (!row) return interaction.reply({ embeds: [errorEmbed(`No embed named \`${name}\` found.`)], ephemeral: true });
      await channel.send({ embeds: [buildEmbedFromRow(row)] });
      return interaction.reply({ embeds: [successEmbed(`Sent embed \`${name}\` to ${channel}.`)], ephemeral: true });
    }

    // ── CREATE ────────────────────────────────────────────────────────
    if (sub === 'create') {
      const name = interaction.options.getString('name').toLowerCase().trim();
      const color = interaction.options.getString('color')?.replace('#', '') || '5865f2';
      const existing = db.prepare('SELECT 1 FROM saved_embeds WHERE guild_id = ? AND name = ?').get(guildId, name);
      if (existing) return interaction.reply({ embeds: [errorEmbed(`An embed named \`${name}\` already exists. Use \`/embed edit\` to modify it.`)], ephemeral: true });

      // Store name+color in customId so modal submit can access it
      const modal = new ModalBuilder()
        .setCustomId(`embed_create_${name}__${color}`)
        .setTitle('⚠️ Create Embed — Do Not Share Passwords');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('title').setLabel('Title of the embed').setStyle(TextInputStyle.Short).setPlaceholder('This is a test title').setRequired(true).setMaxLength(256)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('description').setLabel('Description of the embed').setStyle(TextInputStyle.Paragraph).setPlaceholder('This is a test description').setRequired(true).setMaxLength(4000)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('author').setLabel('Header / Author of the embed').setStyle(TextInputStyle.Short).setPlaceholder('This is a test header').setRequired(false).setMaxLength(256)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('footer').setLabel('Footer of the embed').setStyle(TextInputStyle.Short).setPlaceholder('This is a test footer').setRequired(false).setMaxLength(2048)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('timestamp').setLabel('Add timestamp? (Yes / No)').setStyle(TextInputStyle.Short).setPlaceholder('Yes or No').setRequired(false).setMaxLength(3)
        )
      );

      return interaction.showModal(modal);
    }

    // ── EDIT ──────────────────────────────────────────────────────────
    if (sub === 'edit') {
      const name = interaction.options.getString('name').toLowerCase().trim();
      const row = db.prepare('SELECT * FROM saved_embeds WHERE guild_id = ? AND name = ?').get(guildId, name);
      if (!row) return interaction.reply({ embeds: [errorEmbed(`No embed named \`${name}\` found. Use \`/embed create\` first.`)], ephemeral: true });

      const modal = new ModalBuilder()
        .setCustomId(`embed_edit_${name}__${row.color || '5865f2'}`)
        .setTitle('✏️ Edit Embed — Do Not Share Passwords');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('title').setLabel('Title of the embed').setStyle(TextInputStyle.Short).setValue(row.title || '').setPlaceholder('This is a test title').setRequired(true).setMaxLength(256)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('description').setLabel('Description of the embed').setStyle(TextInputStyle.Paragraph).setValue(row.description || '').setPlaceholder('This is a test description').setRequired(true).setMaxLength(4000)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('author').setLabel('Header / Author of the embed').setStyle(TextInputStyle.Short).setValue(row.author || '').setPlaceholder('This is a test header').setRequired(false).setMaxLength(256)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('footer').setLabel('Footer of the embed').setStyle(TextInputStyle.Short).setValue(row.footer || '').setPlaceholder('This is a test footer').setRequired(false).setMaxLength(2048)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('timestamp').setLabel('Add timestamp? (Yes / No)').setStyle(TextInputStyle.Short).setValue(row.has_timestamp ? 'Yes' : 'No').setPlaceholder('Yes or No').setRequired(false).setMaxLength(3)
        )
      );

      return interaction.showModal(modal);
    }
  },
};
