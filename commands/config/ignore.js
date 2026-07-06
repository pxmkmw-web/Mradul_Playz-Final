const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed } = require('../../utils/permissions');
const { autoDeleteReply } = require('../../utils/autoDelete');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ignore')
    .setDescription("Stop the bot's prefix commands from working in a channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt.setName('channel').setDescription('The channel to ignore').addChannelTypes(ChannelType.GuildText).setRequired(true)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel');
    db.prepare('INSERT OR IGNORE INTO ignored_channels (guild_id, channel_id) VALUES (?, ?)').run(interaction.guild.id, channel.id);
    return autoDeleteReply(interaction, { embeds: [successEmbed(`Prefix commands will now be ignored in ${channel}. Slash commands will continue to work as usual.`)] });
  },
};
