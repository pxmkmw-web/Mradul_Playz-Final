const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { db, getEconomy, getGuildConfig } = require('../../database/db');
const { errorEmbed } = require('../../utils/permissions');

const DAILY_AMOUNT = 500;
const COOLDOWN_MS = 24 * 60 * 60 * 1000;

module.exports = {
  data: new SlashCommandBuilder().setName('daily').setDescription('Claim your daily coins'),
  async execute(interaction) {
    const guildId = interaction.guild.id;
    const userId = interaction.user.id;
    const cfg = getGuildConfig(guildId);
    const currency = cfg?.currency_name || 'coins';
    const cd = db.prepare('SELECT expires_at FROM economy_cooldowns WHERE guild_id = ? AND user_id = ? AND type = ?').get(guildId, userId, 'daily');
    if (cd && Date.now() < cd.expires_at) {
      const left = Math.ceil((cd.expires_at - Date.now()) / 1000 / 60 / 60);
      return interaction.reply({ embeds: [errorEmbed(`You've already claimed your daily reward. Come back in ${left}h to collect it again.`)], ephemeral: true });
    }
    getEconomy(guildId, userId);
    db.prepare('UPDATE economy SET wallet = wallet + ? WHERE guild_id = ? AND user_id = ?').run(DAILY_AMOUNT, guildId, userId);
    db.prepare('INSERT OR REPLACE INTO economy_cooldowns (guild_id, user_id, type, expires_at) VALUES (?, ?, ?, ?)').run(guildId, userId, 'daily', Date.now() + COOLDOWN_MS);
    const eco = getEconomy(guildId, userId);
    const embed = new EmbedBuilder().setColor(0x57f287).setTitle('💰 Daily Claimed!')
      .setDescription(`You received **${DAILY_AMOUNT} ${currency}**!\nNew balance: **${eco.wallet} ${currency}**`);
    await interaction.reply({ embeds: [embed] });
  },
};
