const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db, xpForLevel } = require('../../database/db');
const { successEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder().setName('addlevel').setDescription('Add levels to a user')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addIntegerOption(o => o.setName('levels').setDescription('Levels to add').setMinValue(1).setRequired(true)),
  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const add = interaction.options.getInteger('levels');
    const guildId = interaction.guild.id;
    let row = db.prepare('SELECT * FROM levels WHERE guild_id = ? AND user_id = ?').get(guildId, target.id);
    if (!row) { db.prepare('INSERT OR IGNORE INTO levels (guild_id, user_id) VALUES (?, ?)').run(guildId, target.id); row = { xp: 0, level: 0 }; }
    const newLevel = (row.level || 0) + add;
    const newXp = xpForLevel(newLevel);
    db.prepare('UPDATE levels SET xp = ?, level = ? WHERE guild_id = ? AND user_id = ?').run(newXp, newLevel, guildId, target.id);
    await interaction.reply({ embeds: [successEmbed(`Added **${add}** level(s) to **${target.tag}**. Now Level **${newLevel}**.`)] });
  },
};
