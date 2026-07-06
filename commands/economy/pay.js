const { SlashCommandBuilder } = require('discord.js');
const { db, getEconomy, getGuildConfig } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder().setName('pay').setDescription('Pay another user coins')
    .addUserOption(o => o.setName('user').setDescription('User to pay').setRequired(true))
    .addIntegerOption(o => o.setName('amount').setDescription('Amount to pay').setMinValue(1).setRequired(true)),
  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('amount');
    const guildId = interaction.guild.id; const userId = interaction.user.id;
    if (target.id === userId) return interaction.reply({ embeds: [errorEmbed("You can't send money to yourself.")], ephemeral: true });
    if (target.bot) return interaction.reply({ embeds: [errorEmbed("Bots can't receive payments.")], ephemeral: true });
    const currency = getGuildConfig(guildId)?.currency_name || 'coins';
    const eco = getEconomy(guildId, userId);
    if ((eco.wallet || 0) < amount) return interaction.reply({ embeds: [errorEmbed(`You only have ${eco.wallet || 0} ${currency} in your wallet.`)], ephemeral: true });
    getEconomy(guildId, target.id);
    db.prepare('UPDATE economy SET wallet = wallet - ? WHERE guild_id = ? AND user_id = ?').run(amount, guildId, userId);
    db.prepare('UPDATE economy SET wallet = wallet + ? WHERE guild_id = ? AND user_id = ?').run(amount, guildId, target.id);
    await interaction.reply({ embeds: [successEmbed(`You sent ${amount} ${currency} to ${target.tag} successfully.`)] });
  },
};
