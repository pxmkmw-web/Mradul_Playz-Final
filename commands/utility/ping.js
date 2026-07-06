const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder().setName('ping').setDescription('Check the bot\'s latency'),

  async execute(interaction) {
    const sent = await interaction.reply({ content: 'Checking my response time...', fetchReply: true });
    const roundtrip = sent.createdTimestamp - interaction.createdTimestamp;
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setDescription(`🏓 Pong!\nRoundtrip: **${roundtrip}ms**\nWebSocket: **${interaction.client.ws.ping}ms**`);
    await interaction.editReply({ content: null, embeds: [embed] });
  },
};
