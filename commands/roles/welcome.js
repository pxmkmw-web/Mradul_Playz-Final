const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('welcome')
    .setDescription('Set the welcome channel and message')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt.setName('channel').setDescription('Channel to send welcome messages in').addChannelTypes(ChannelType.GuildText).setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('message')
        .setDescription('Welcome message. Use {user} for mention, {server} for server name')
        .setRequired(true)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel');
    const message = interaction.options.getString('message');

    db.prepare(
      'INSERT INTO guild_config (guild_id, welcome_channel, welcome_message) VALUES (?, ?, ?) ' +
        'ON CONFLICT(guild_id) DO UPDATE SET welcome_channel = excluded.welcome_channel, welcome_message = excluded.welcome_message'
    ).run(interaction.guild.id, channel.id, message);

    await interaction.reply({ embeds: [successEmbed(`Welcome messages will now be sent in ${channel}.`)] });
  },
};
