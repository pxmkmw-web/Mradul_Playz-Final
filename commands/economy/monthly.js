const { SlashCommandBuilder } = require('discord.js');
const { db, getEconomy, getGuildConfig } = require('../../database/db');

const AMOUNT = 10000;
const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

module.exports = {
  data: new SlashCommandBuilder().setName('monthly').setDescription('Claim your monthly coins'),
  async execute(interaction) {
    const guildId = interaction.guild.id;
    const userId = interaction.user.id;
    const currency = getGuildConfig(guildId)?.currency_name || 'coins';

    const cd = db.prepare("SELECT expires_at FROM economy_cooldowns WHERE guild_id = ? AND user_id = ? AND type = 'monthly'").get(guildId, userId);
    if (cd && Date.now() < cd.expires_at) {
      const daysLeft = Math.ceil((cd.expires_at - Date.now()) / 86400000);
      return interaction.reply(`You've already collected this month's reward. Your next monthly payout will be available in about ${daysLeft} day${daysLeft === 1 ? '' : 's'}.`);
    }

    getEconomy(guildId, userId);
    db.prepare('UPDATE economy SET wallet = wallet + ? WHERE guild_id = ? AND user_id = ?').run(AMOUNT, guildId, userId);
    db.prepare("INSERT OR REPLACE INTO economy_cooldowns (guild_id, user_id, type, expires_at) VALUES (?, ?, 'monthly', ?)").run(guildId, userId, Date.now() + COOLDOWN_MS);

    return interaction.reply(`Your monthly reward has been added! ${AMOUNT} ${currency} has been deposited into your wallet.`);
  },
};
