const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { db, getEconomy, getGuildConfig } = require('../../database/db');
const { errorEmbed } = require('../../utils/permissions');

const COOLDOWN_MS = 30 * 60 * 1000;
const SUCCESS_CHANCE = 0.55;

module.exports = {
  data: new SlashCommandBuilder().setName('rob').setDescription('Attempt to rob another user\'s wallet')
    .addUserOption(o => o.setName('user').setDescription('User to rob').setRequired(true)),
  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const guildId = interaction.guild.id; const userId = interaction.user.id;
    const currency = getGuildConfig(guildId)?.currency_name || 'coins';
    if (target.id === userId) return interaction.reply({ embeds: [errorEmbed("You can't rob yourself.")], ephemeral: true });
    if (target.bot) return interaction.reply({ embeds: [errorEmbed(`Bots don't carry any ${currency} to steal.`)], ephemeral: true });
    const cd = db.prepare('SELECT expires_at FROM economy_cooldowns WHERE guild_id = ? AND user_id = ? AND type = ?').get(guildId, userId, 'rob');
    if (cd && Date.now() < cd.expires_at) {
      const left = Math.ceil((cd.expires_at - Date.now()) / 1000 / 60);
      return interaction.reply({ embeds: [errorEmbed(`You're still laying low after your last robbery. Try again in ${left} minute(s).`)], ephemeral: true });
    }
    const targetEco = getEconomy(guildId, target.id);
    if ((targetEco.wallet || 0) < 50) return interaction.reply({ embeds: [errorEmbed(`${target.tag} doesn't have enough ${currency} to rob right now.`)], ephemeral: true });
    getEconomy(guildId, userId);
    db.prepare('INSERT OR REPLACE INTO economy_cooldowns (guild_id, user_id, type, expires_at) VALUES (?, ?, ?, ?)').run(guildId, userId, 'rob', Date.now() + COOLDOWN_MS);
    if (Math.random() < SUCCESS_CHANCE) {
      const pct = Math.random() * 0.2 + 0.1; // steal 10-30%
      const stolen = Math.max(1, Math.floor((targetEco.wallet || 0) * pct));
      db.prepare('UPDATE economy SET wallet = wallet - ? WHERE guild_id = ? AND user_id = ?').run(stolen, guildId, target.id);
      db.prepare('UPDATE economy SET wallet = wallet + ? WHERE guild_id = ? AND user_id = ?').run(stolen, guildId, userId);
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x57f287).setTitle('🦹 Rob Successful!').setDescription(`You robbed **${stolen} ${currency}** from **${target.tag}**!`)] });
    } else {
      const fine = Math.floor(Math.random() * 200) + 100;
      const myEco = getEconomy(guildId, userId);
      const actualFine = Math.min(fine, myEco.wallet || 0);
      db.prepare('UPDATE economy SET wallet = wallet - ? WHERE guild_id = ? AND user_id = ?').run(actualFine, guildId, userId);
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0xed4245).setTitle('🚓 Caught!').setDescription(`You got caught trying to rob **${target.tag}** and paid a **${actualFine} ${currency}** fine!`)] });
    }
  },
};
