const { Events, EmbedBuilder } = require('discord.js');
const { sendLog } = require('../utils/logger');

module.exports = {
  name: Events.MessageDelete,
  async execute(message) {
    if (!message.guild || message.author?.bot) return;
    const embed = new EmbedBuilder()
      .setColor(0xed4245)
      .setTitle('🗑️ Message Deleted')
      .addFields(
        { name: 'Author', value: message.author ? `${message.author.tag} (<@${message.author.id}>)` : 'Unknown', inline: true },
        { name: 'Channel', value: `<#${message.channel.id}>`, inline: true },
        { name: 'Content', value: message.content?.slice(0, 1024) || '*No text content*' }
      )
      .setTimestamp();
    await sendLog(message.client, message.guild.id, embed);
  },
};
