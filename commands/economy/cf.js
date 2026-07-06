const { SlashCommandBuilder } = require('discord.js');
const { db, getEconomy, getGuildConfig } = require('../../database/db');

const COOLDOWN_MS = 15 * 1000;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('cf')
    .setDescription('Flip a coin and bet on the outcome')
    .addIntegerOption((opt) => opt.setName('amount').setDescription('How much to bet').setRequired(true).setMinValue(1))
    .addStringOption((opt) =>
      opt.setName('side').setDescription('Heads or tails').setRequired(true).addChoices({ name: 'Heads', value: 'heads' }, { name: 'Tails', value: 'tails' })
    ),

  async execute(interaction) {
    const guildId = interaction.guild.id;
    const userId = interaction.user.id;
    const amount = interaction.options.getInteger('amount');
    const side = interaction.options.getString('side');
    const currency = getGuildConfig(guildId)?.currency_name || 'coins';

    const cd = db.prepare("SELECT expires_at FROM economy_cooldowns WHERE guild_id = ? AND user_id = ? AND type = 'cf'").get(guildId, userId);
    if (cd && Date.now() < cd.expires_at) {
      const secondsLeft = Math.ceil((cd.expires_at - Date.now()) / 1000);
      return interaction.reply(`You're on cooldown. Please wait ${secondsLeft} seconds before flipping another coin.`);
    }

    const eco = getEconomy(guildId, userId);
    if (amount > (eco.wallet || 0)) {
      return interaction.reply(`You don't have enough ${currency}. Your wallet currently has ${eco.wallet || 0} ${currency}.`);
    }

    db.prepare("INSERT OR REPLACE INTO economy_cooldowns (guild_id, user_id, type, expires_at) VALUES (?, ?, 'cf', ?)").run(guildId, userId, Date.now() + COOLDOWN_MS);

    const result = Math.random() < 0.5 ? 'heads' : 'tails';
    const won = result === side;
    const delta = won ? amount : -amount;
    db.prepare('UPDATE economy SET wallet = wallet + ? WHERE guild_id = ? AND user_id = ?').run(delta, guildId, userId);

    const flipText = `The coin lands on **${result}**.`;
    if (won) {
      return interaction.reply(`${flipText} Nice call! You guessed correctly and earned ${amount} ${currency}.`);
    }
    return interaction.reply(`${flipText} Better luck next time! You lost ${amount} ${currency}.`);
  },
};
