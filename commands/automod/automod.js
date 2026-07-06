const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db, getAutomodConfig } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('automod')
    .setDescription('Configure auto-moderation features')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('antispam')
        .setDescription('Toggle anti-spam (rapid message) detection')
        .addStringOption((opt) => opt.setName('toggle').setDescription('on or off').setRequired(true).addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' }))
    )
    .addSubcommand((sub) =>
      sub
        .setName('antilink')
        .setDescription('Toggle deleting messages containing links')
        .addStringOption((opt) => opt.setName('toggle').setDescription('on or off').setRequired(true).addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' }))
        .addChannelOption((opt) => opt.setName('whitelist').setDescription('Channel where links are still allowed').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('antiinvite')
        .setDescription('Toggle deleting Discord invite links')
        .addStringOption((opt) => opt.setName('toggle').setDescription('on or off').setRequired(true).addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' }))
    )
    .addSubcommand((sub) =>
      sub
        .setName('wordfilter')
        .setDescription('Toggle the bad word filter')
        .addStringOption((opt) => opt.setName('toggle').setDescription('on or off').setRequired(false).addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' }))
        .addStringOption((opt) => opt.setName('add').setDescription('Add a word to the filter').setRequired(false))
        .addStringOption((opt) => opt.setName('remove').setDescription('Remove a word from the filter').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('capsfilter')
        .setDescription('Toggle excessive caps detection')
        .addStringOption((opt) => opt.setName('toggle').setDescription('on or off').setRequired(true).addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' }))
        .addIntegerOption((opt) => opt.setName('threshold').setDescription('Percent caps to trigger (default 70)').setMinValue(10).setMaxValue(100).setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('mentionspam')
        .setDescription('Toggle mass-mention detection')
        .addStringOption((opt) => opt.setName('toggle').setDescription('on or off').setRequired(true).addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' }))
        .addIntegerOption((opt) => opt.setName('limit').setDescription('Mentions in one message to trigger (default 5)').setMinValue(1).setMaxValue(50).setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('raidprotection')
        .setDescription('Toggle raid protection (mass join detection)')
        .addStringOption((opt) => opt.setName('toggle').setDescription('on or off').setRequired(true).addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' }))
    )
    .addSubcommand((sub) => sub.setName('status').setDescription('View current automod configuration')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;
    getAutomodConfig(guildId); // ensures row exists

    const toggleVal = (t) => (t === 'on' ? 1 : 0);

    if (sub === 'antispam') {
      const toggle = interaction.options.getString('toggle');
      db.prepare('UPDATE automod_config SET antispam = ? WHERE guild_id = ?').run(toggleVal(toggle), guildId);
      return interaction.reply({ embeds: [successEmbed(`Anti-spam has been turned **${toggle}**. The new setting is now active for this server.`)] });
    }

    if (sub === 'antilink') {
      const toggle = interaction.options.getString('toggle');
      const whitelist = interaction.options.getChannel('whitelist');
      db.prepare('UPDATE automod_config SET antilink = ?, link_whitelist_channel = COALESCE(?, link_whitelist_channel) WHERE guild_id = ?').run(
        toggleVal(toggle),
        whitelist ? whitelist.id : null,
        guildId
      );
      return interaction.reply({ embeds: [successEmbed(`Anti-link turned **${toggle}**.${whitelist ? ` Whitelisted channel: ${whitelist}` : ''}`)] });
    }

    if (sub === 'antiinvite') {
      const toggle = interaction.options.getString('toggle');
      db.prepare('UPDATE automod_config SET antiinvite = ? WHERE guild_id = ?').run(toggleVal(toggle), guildId);
      return interaction.reply({ embeds: [successEmbed(`Anti-invite protection has been turned **${toggle}**.`)] });
    }

    if (sub === 'wordfilter') {
      const toggle = interaction.options.getString('toggle');
      const add = interaction.options.getString('add');
      const remove = interaction.options.getString('remove');

      if (toggle) {
        db.prepare('UPDATE automod_config SET wordfilter = ? WHERE guild_id = ?').run(toggleVal(toggle), guildId);
      }
      if (add) {
        db.prepare('INSERT OR IGNORE INTO word_filter_list (guild_id, word) VALUES (?, ?)').run(guildId, add.toLowerCase());
      }
      if (remove) {
        db.prepare('DELETE FROM word_filter_list WHERE guild_id = ? AND word = ?').run(guildId, remove.toLowerCase());
      }
      if (!toggle && !add && !remove) {
        return interaction.reply({ embeds: [errorEmbed('Please provide at least one option: "toggle", "add", or "remove".')], ephemeral: true });
      }
      return interaction.reply({ embeds: [successEmbed("The word filter has been updated successfully.")] });
    }

    if (sub === 'capsfilter') {
      const toggle = interaction.options.getString('toggle');
      const threshold = interaction.options.getInteger('threshold');
      db.prepare('UPDATE automod_config SET capsfilter = ?, caps_threshold = COALESCE(?, caps_threshold) WHERE guild_id = ?').run(
        toggleVal(toggle),
        threshold,
        guildId
      );
      return interaction.reply({ embeds: [successEmbed(`Caps filter turned **${toggle}**.${threshold ? ` Threshold: ${threshold}%` : ''}`)] });
    }

    if (sub === 'mentionspam') {
      const toggle = interaction.options.getString('toggle');
      const limit = interaction.options.getInteger('limit');
      db.prepare('UPDATE automod_config SET mentionspam = ?, mention_limit = COALESCE(?, mention_limit) WHERE guild_id = ?').run(
        toggleVal(toggle),
        limit,
        guildId
      );
      return interaction.reply({ embeds: [successEmbed(`Mention spam protection turned **${toggle}**.${limit ? ` Limit: ${limit}` : ''}`)] });
    }

    if (sub === 'raidprotection') {
      const toggle = interaction.options.getString('toggle');
      db.prepare('UPDATE automod_config SET raidprotection = ? WHERE guild_id = ?').run(toggleVal(toggle), guildId);
      return interaction.reply({ embeds: [successEmbed(`Raid protection has been turned **${toggle}**.`)] });
    }

    if (sub === 'status') {
      const cfg = getAutomodConfig(guildId);
      const words = db.prepare('SELECT word FROM word_filter_list WHERE guild_id = ?').all(guildId).map((w) => w.word);
      const onOff = (v) => (v ? '🟢 on' : '🔴 off');
      const lines = [
        `**Anti-spam:** ${onOff(cfg.antispam)}`,
        `**Anti-link:** ${onOff(cfg.antilink)}${cfg.link_whitelist_channel ? ` (whitelist: <#${cfg.link_whitelist_channel}>)` : ''}`,
        `**Anti-invite:** ${onOff(cfg.antiinvite)}`,
        `**Word filter:** ${onOff(cfg.wordfilter)} (${words.length} word(s))`,
        `**Caps filter:** ${onOff(cfg.capsfilter)} (threshold: ${cfg.caps_threshold}%)`,
        `**Mention spam:** ${onOff(cfg.mentionspam)} (limit: ${cfg.mention_limit})`,
        `**Raid protection:** ${onOff(cfg.raidprotection)}`,
      ];
      return interaction.reply({ content: lines.join('\n'), ephemeral: true });
    }
  },
};
