const { SlashCommandBuilder } = require('discord.js');
const { db } = require('../../database/db');
const { autoDeleteReply } = require('../../utils/autoDelete');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('afk')
    .setDescription('Mark yourself as AFK')
    .addStringOption((opt) => opt.setName('reason').setDescription('Reason for being AFK').setRequired(false)),

  async execute(interaction) {
    const reason = interaction.options.getString('reason') || 'AFK';

    db.prepare('INSERT OR REPLACE INTO afk (user_id, guild_id, reason, set_at) VALUES (?, ?, ?, ?)').run(
      interaction.user.id,
      interaction.guild.id,
      reason,
      Date.now()
    );

    await autoDeleteReply(interaction, { content: `${interaction.user} is now marked as AFK.\nReason: ${reason}\nAnyone who mentions you will be informed.` }, 8000);
  },
};
