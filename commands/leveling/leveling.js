const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { db, getLevelConfig } = require('../../database/db');
const { successEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leveling')
    .setDescription('Configure the leveling system')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub => sub.setName('toggle')
      .setDescription('Enable or disable leveling')
      .addStringOption(o => o.setName('toggle').setDescription('on or off').setRequired(true)
        .addChoices({ name: 'on', value: '1' }, { name: 'off', value: '0' })))
    .addSubcommand(sub => sub.setName('channel')
      .setDescription('Set the channel where level-up messages are sent')
      .addChannelOption(o => o.setName('set').setDescription('Level-up channel (leave blank to use the same channel as the message)').addChannelTypes(ChannelType.GuildText).setRequired(false))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;
    db.prepare('INSERT OR IGNORE INTO level_config (guild_id) VALUES (?)').run(guildId);

    if (sub === 'toggle') {
      const val = interaction.options.getString('toggle');
      db.prepare('UPDATE level_config SET enabled = ? WHERE guild_id = ?').run(parseInt(val), guildId);
      return interaction.reply({ embeds: [successEmbed(`Leveling system turned **${val === '1' ? 'on ✅' : 'off ❌'}**.`)] });
    }

    if (sub === 'channel') {
      const channel = interaction.options.getChannel('set');
      db.prepare('UPDATE level_config SET channel_id = ? WHERE guild_id = ?').run(channel ? channel.id : null, guildId);
      return interaction.reply({
        embeds: [successEmbed(
          channel
            ? `Level-up messages will be sent in ${channel}.`
            : 'Level-up messages will now be sent in the same channel as the leveled-up message.'
        )]
      });
    }
  },
};
