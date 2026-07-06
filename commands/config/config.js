const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed } = require('../../utils/permissions');

const channelOption = (opt) =>
  opt.setName('channel').setDescription('The channel to use').addChannelTypes(ChannelType.GuildText).setRequired(true);

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName('setlog')
      .setDescription('Set the channel for general logs (message edits/deletes, joins/leaves)')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addChannelOption(channelOption),
    async execute(interaction) {
      const channel = interaction.options.getChannel('channel');
      db.prepare(
        'INSERT INTO guild_config (guild_id, log_channel) VALUES (?, ?) ON CONFLICT(guild_id) DO UPDATE SET log_channel = excluded.log_channel'
      ).run(interaction.guild.id, channel.id);
      await interaction.reply({ embeds: [successEmbed(`General logs will now be sent to ${channel}.`)] });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('setmodlog')
      .setDescription('Set the channel for moderation logs (kicks, bans, warns, timeouts)')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addChannelOption(channelOption),
    async execute(interaction) {
      const channel = interaction.options.getChannel('channel');
      db.prepare(
        'INSERT INTO guild_config (guild_id, modlog_channel) VALUES (?, ?) ON CONFLICT(guild_id) DO UPDATE SET modlog_channel = excluded.modlog_channel'
      ).run(interaction.guild.id, channel.id);
      await interaction.reply({ embeds: [successEmbed(`Moderator logs will now be sent to ${channel}.`)] });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('setwelcome')
      .setDescription('Set the welcome channel (alias for /welcome)')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addChannelOption(channelOption)
      .addStringOption((opt) =>
        opt.setName('message').setDescription('Welcome message. Use {user} and {server}').setRequired(true)
      ),
    async execute(interaction) {
      const channel = interaction.options.getChannel('channel');
      const message = interaction.options.getString('message');
      db.prepare(
        'INSERT INTO guild_config (guild_id, welcome_channel, welcome_message) VALUES (?, ?, ?) ' +
          'ON CONFLICT(guild_id) DO UPDATE SET welcome_channel = excluded.welcome_channel, welcome_message = excluded.welcome_message'
      ).run(interaction.guild.id, channel.id, message);
      await interaction.reply({ embeds: [successEmbed(`Welcome messages have been configured successfully. They'll be sent in ${channel}.`)] });
    },
  },
];
