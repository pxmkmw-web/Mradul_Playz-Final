const { SlashCommandBuilder } = require('discord.js');
const { db, getEconomy, getGuildConfig } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder().setName('deposit').setDescription('Deposit coins into your bank')
    .addStringOption(o => o.setName('amount').setDescription('Amount to deposit or "all"').setRequired(true)),
  async execute(interaction) {
    const guildId = interaction.guild.id; const userId = interaction.user.id;
    const currency = getGuildConfig(guildId)?.currency_name || 'coins';
    const eco = getEconomy(guildId, userId);
    const input = interaction.options.getString('amount');
    const amount = input === 'all' ? (eco.wallet || 0) : parseInt(input);
    if (isNaN(amount) || amount <= 0) return interaction.reply({ embeds: [errorEmbed('Please enter a valid amount or use "all".')], ephemeral: true });
    if (amount > (eco.wallet || 0)) return interaction.reply({ embeds: [errorEmbed(`You only have ${eco.wallet || 0} ${currency} available in your wallet.`)], ephemeral: true });
    db.prepare('UPDATE economy SET wallet = wallet - ?, bank = bank + ? WHERE guild_id = ? AND user_id = ?').run(amount, amount, guildId, userId);
    await interaction.reply({ embeds: [successEmbed(`Successfully deposited ${amount} ${currency} into your bank account.`)] });
  },
};
