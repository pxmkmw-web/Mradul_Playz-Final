const { Events, EmbedBuilder } = require('discord.js');
const { sendLog } = require('../utils/logger');

module.exports = {
  name: Events.MessageUpdate,
  async execute(oldMsg, newMsg) {
    if (!newMsg.guild || newMsg.author?.bot) return;
    if (oldMsg.content === newMsg.content) return;
    const embed = new EmbedBuilder()
      .setColor(0xfee75c)
      .setTitle('✏️ Message Edited')
      .setURL(newMsg.url)
      .addFields(
        { name: 'Author', value: `${newMsg.author.tag} (<@${newMsg.author.id}>)`, inline: true },
        { name: 'Channel', value: `<#${newMsg.channel.id}>`, inline: true },
        { name: 'Before', value: oldMsg.content?.slice(0, 512) || '*Unknown*' },
        { name: 'After', value: newMsg.content?.slice(0, 512) || '*Empty*' }
      )
      .setTimestamp();
    await sendLog(newMsg.client, newMsg.guild.id, embed);
  },
};
