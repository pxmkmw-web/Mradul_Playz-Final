const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');
const { autoDeleteReply } = require('../../utils/autoDelete');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('counting')
    .setDescription('Manage the counting game')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommandGroup((group) =>
      group
        .setName('channel')
        .setDescription('Set the counting channel')
        .addSubcommand((sub) =>
          sub.setName('set').setDescription('Set which channel is used for counting').addChannelOption((opt) => opt.setName('channel').setDescription('The counting channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
        )
        .addSubcommand((sub) => sub.setName('remove').setDescription('Turn off counting and unset the channel'))
    )
    .addSubcommand((sub) => sub.setName('start').setDescription('Start (or restart) the count from 1'))
    .addSubcommand((sub) => sub.setName('reset').setDescription('Reset the count back to 1 without changing the channel')),

  async execute(interaction) {
    const group = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (group === 'channel' && sub === 'set') {
      const channel = interaction.options.getChannel('channel');
      db.prepare(
        'INSERT INTO counting_config (guild_id, channel_id, current_count, active) VALUES (?, ?, 0, 0) ' +
          'ON CONFLICT(guild_id) DO UPDATE SET channel_id = excluded.channel_id, current_count = 0, active = 0, last_user_id = NULL'
      ).run(guildId, channel.id);
      return interaction.reply({ embeds: [successEmbed(`Counting channel set to ${channel}. Run \`/counting start\` when you're ready to go live.`)] });
    }

    if (group === 'channel' && sub === 'remove') {
      db.prepare('UPDATE counting_config SET channel_id = NULL, active = 0 WHERE guild_id = ?').run(guildId);
      return interaction.reply({ embeds: [successEmbed('Counting has been disabled, and the counting channel has been cleared.')] });
    }

    const cfg = db.prepare('SELECT * FROM counting_config WHERE guild_id = ?').get(guildId);
    if (!cfg?.channel_id) {
      return interaction.reply({ embeds: [errorEmbed('No counting channel has been configured yet. Run "/counting channel set" to get started.')], ephemeral: true });
    }
    const channel = interaction.guild.channels.cache.get(cfg.channel_id);

    if (sub === 'start') {
      db.prepare('UPDATE counting_config SET active = 1, current_count = 0, last_user_id = NULL WHERE guild_id = ?').run(guildId);
      await channel?.send("Counting's live in here. First number's **1** — go.").catch(() => {});
      return autoDeleteReply(interaction, { embeds: [successEmbed(`Counting has been started in ${channel}. Good luck keeping the streak alive!`)] }, 5000);
    }

    if (sub === 'reset') {
      const highScore = Math.max(cfg.high_score || 0, cfg.current_count || 0);
      db.prepare('UPDATE counting_config SET current_count = 0, last_user_id = NULL, high_score = ? WHERE guild_id = ?').run(highScore, guildId);
      await channel?.send('Count got reset back to 1. Next person, kick it off.').catch(() => {});
      return autoDeleteReply(interaction, { embeds: [successEmbed(`The counting progress in ${channel} has been reset.`)] }, 5000);
    }
  },
};
