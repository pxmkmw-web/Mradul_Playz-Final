const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db, getEconomy, getGuildConfig } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder().setName('eco').setDescription('Admin economy management')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub => sub.setName('give').setDescription('Give coins to a user')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
      .addIntegerOption(o => o.setName('amount').setDescription('Amount').setMinValue(1).setRequired(true)))
    .addSubcommand(sub => sub.setName('take').setDescription('Take coins from a user')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
      .addIntegerOption(o => o.setName('amount').setDescription('Amount').setMinValue(1).setRequired(true)))
    .addSubcommand(sub => sub.setName('reset').setDescription('Reset a user\'s economy')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(sub => sub.setName('setbalance').setDescription('Set exact balance (Admin only)')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
      .addIntegerOption(o => o.setName('wallet').setDescription('Wallet amount').setMinValue(0).setRequired(true))
      .addIntegerOption(o => o.setName('bank').setDescription('Bank amount').setMinValue(0).setRequired(false)))
    .addSubcommand(sub => sub.setName('setcurrency').setDescription('Set the server currency name')
      .addStringOption(o => o.setName('name').setDescription('Currency name e.g. gems, rupees').setRequired(true)))
    .addSubcommand(sub => sub.setName('setemoji').setDescription('Set the emoji shown next to the currency')
      .addStringOption(o => o.setName('emoji').setDescription('An emoji, e.g. 🪙 or 💎').setRequired(true))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;
    const currency = getGuildConfig(guildId)?.currency_name || 'coins';

    if (sub === 'setbalance' && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ embeds: [errorEmbed('You need the Administrator permission to use "/eco setbalance".')], ephemeral: true });
    }

    if (sub === 'give') {
      const target = interaction.options.getUser('user');
      const amount = interaction.options.getInteger('amount');
      getEconomy(guildId, target.id);
      db.prepare('UPDATE economy SET wallet = wallet + ? WHERE guild_id = ? AND user_id = ?').run(amount, guildId, target.id);
      return interaction.reply({ embeds: [successEmbed(`${amount} ${currency} has been added to ${target.tag}'s balance.`)] });
    }

    if (sub === 'take') {
      const target = interaction.options.getUser('user');
      const amount = interaction.options.getInteger('amount');
      const eco = getEconomy(guildId, target.id);
      const actualTake = Math.min(amount, (eco.wallet || 0) + (eco.bank || 0));
      let fromWallet = Math.min(amount, eco.wallet || 0);
      let fromBank = amount - fromWallet;
      db.prepare('UPDATE economy SET wallet = MAX(0, wallet - ?), bank = MAX(0, bank - ?) WHERE guild_id = ? AND user_id = ?').run(fromWallet, fromBank, guildId, target.id);
      return interaction.reply({ embeds: [successEmbed(`Removed ${actualTake} ${currency} from ${target.tag}'s balance.`)] });
    }

    if (sub === 'reset') {
      const target = interaction.options.getUser('user');
      db.prepare('UPDATE economy SET wallet = 0, bank = 0 WHERE guild_id = ? AND user_id = ?').run(guildId, target.id);
      db.prepare('DELETE FROM economy_cooldowns WHERE guild_id = ? AND user_id = ?').run(guildId, target.id);
      return interaction.reply({ embeds: [successEmbed(`${target.tag}'s economy data has been reset.`)] });
    }

    if (sub === 'setbalance') {
      const target = interaction.options.getUser('user');
      const wallet = interaction.options.getInteger('wallet');
      const bank = interaction.options.getInteger('bank') ?? 0;
      getEconomy(guildId, target.id);
      db.prepare('UPDATE economy SET wallet = ?, bank = ? WHERE guild_id = ? AND user_id = ?').run(wallet, bank, guildId, target.id);
      return interaction.reply({ embeds: [successEmbed(`Updated ${target.tag}'s balance to ${wallet} ${currency} in their wallet and ${bank} ${currency} in their bank.`)] });
    }

    if (sub === 'setcurrency') {
      const name = interaction.options.getString('name').slice(0, 30);
      db.prepare('INSERT OR IGNORE INTO guild_config (guild_id) VALUES (?)').run(guildId);
      db.prepare('UPDATE guild_config SET currency_name = ? WHERE guild_id = ?').run(name, guildId);
      return interaction.reply({ embeds: [successEmbed(`The server currency has been renamed to ${name}.`)] });
    }

    if (sub === 'setemoji') {
      const emoji = interaction.options.getString('emoji').trim().slice(0, 30);
      db.prepare('INSERT OR IGNORE INTO guild_config (guild_id) VALUES (?)').run(guildId);
      db.prepare('UPDATE guild_config SET currency_emoji = ? WHERE guild_id = ?').run(emoji, guildId);
      return interaction.reply({ embeds: [successEmbed(`The currency emoji has been updated to ${emoji}.`)] });
    }
  },
};
