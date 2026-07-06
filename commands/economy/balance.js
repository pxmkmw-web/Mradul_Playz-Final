const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getEconomy, getGuildConfig } = require('../../database/db');

module.exports = {
  data: new SlashCommandBuilder().setName('balance').setDescription('Check your or another user\'s balance')
    .addUserOption(o => o.setName('user').setDescription('User to check').setRequired(false)),
  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;
    const eco = getEconomy(interaction.guild.id, target.id);
    const cfg = getGuildConfig(interaction.guild.id);
    const currency = cfg?.currency_name || 'coins';
    const embed = new EmbedBuilder().setColor(0xf1c40f).setTitle(`💰 ${target.username}'s Balance`)
      .setThumbnail(target.displayAvatarURL())
      .addFields(
        { name: '👝 Wallet', value: `${eco.wallet || 0} ${currency}`, inline: true },
        { name: '🏦 Bank', value: `${eco.bank || 0} ${currency}`, inline: true },
        { name: '💎 Total', value: `${(eco.wallet || 0) + (eco.bank || 0)} ${currency}`, inline: true }
      );
    await interaction.reply({ embeds: [embed] });
  },
};
