const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('autoresponder')
    .setDescription('Manage automatic keyword responses')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub => sub.setName('add')
      .setDescription('Add an auto-response')
      .addStringOption(o => o.setName('trigger').setDescription('Trigger word/phrase').setRequired(true))
      .addStringOption(o => o.setName('response').setDescription('Bot response').setRequired(true)))
    .addSubcommand(sub => sub.setName('remove')
      .setDescription('Remove an auto-response')
      .addStringOption(o => o.setName('trigger').setDescription('Trigger to remove').setRequired(true)))
    .addSubcommand(sub => sub.setName('edit')
      .setDescription('Edit an auto-response')
      .addStringOption(o => o.setName('trigger').setDescription('Trigger to edit').setRequired(true))
      .addStringOption(o => o.setName('response').setDescription('New response').setRequired(true)))
    .addSubcommand(sub => sub.setName('list').setDescription('List all auto-responders')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'add') {
      const trigger = interaction.options.getString('trigger').toLowerCase().trim();
      const response = interaction.options.getString('response');
      const existing = db.prepare('SELECT 1 FROM autoresponders WHERE guild_id = ? AND trigger = ?').get(guildId, trigger);
      if (existing) return interaction.reply({ embeds: [errorEmbed("An auto-responder with that trigger already exists. Use \"/autoresponder edit\" if you'd like to update it.")], ephemeral: true });
      db.prepare('INSERT INTO autoresponders (guild_id, trigger, response) VALUES (?, ?, ?)').run(guildId, trigger, response);
      return interaction.reply({ embeds: [successEmbed(`Auto-responder added for trigger \`${trigger}\`.`)] });
    }

    if (sub === 'remove') {
      const trigger = interaction.options.getString('trigger').toLowerCase().trim();
      // FIX: SELECT first to confirm existence, then DELETE
      const existing = db.prepare('SELECT 1 FROM autoresponders WHERE guild_id = ? AND trigger = ?').get(guildId, trigger);
      if (!existing) return interaction.reply({ embeds: [errorEmbed(`No auto-responder found for \`${trigger}\`.\nUse \`/autoresponder list\` to see all triggers.`)], ephemeral: true });
      db.prepare('DELETE FROM autoresponders WHERE guild_id = ? AND trigger = ?').run(guildId, trigger);
      return interaction.reply({ embeds: [successEmbed(`Removed auto-responder for \`${trigger}\`.`)] });
    }

    if (sub === 'edit') {
      const trigger = interaction.options.getString('trigger').toLowerCase().trim();
      const response = interaction.options.getString('response');
      // FIX: SELECT first to confirm existence, then UPDATE
      const existing = db.prepare('SELECT 1 FROM autoresponders WHERE guild_id = ? AND trigger = ?').get(guildId, trigger);
      if (!existing) return interaction.reply({ embeds: [errorEmbed(`No auto-responder found for \`${trigger}\`.\nUse \`/autoresponder list\` to see all triggers.`)], ephemeral: true });
      db.prepare('UPDATE autoresponders SET response = ? WHERE guild_id = ? AND trigger = ?').run(response, guildId, trigger);
      return interaction.reply({ embeds: [successEmbed(`Updated auto-responder for \`${trigger}\`.`)] });
    }

    if (sub === 'list') {
      const rows = db.prepare('SELECT trigger, response FROM autoresponders WHERE guild_id = ?').all(guildId);
      if (!rows.length) return interaction.reply({ content: "There aren't any auto-responders set up yet.", ephemeral: true });
      const embed = new EmbedBuilder().setColor(0x5865f2).setTitle('Auto-responders')
        .setDescription(rows.map(r => `**${r.trigger}** → ${r.response}`).join('\n'))
        .setFooter({ text: `${rows.length} trigger(s)` });
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
};
