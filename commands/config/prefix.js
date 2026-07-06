const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');
const { autoDeleteReply } = require('../../utils/autoDelete');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('prefix')
    .setDescription('Manage the text-command prefix for this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Change the prefix used for text commands (e.g. !ping)')
        .addStringOption((opt) => opt.setName('prefix').setDescription('New prefix, up to 5 characters').setRequired(true).setMaxLength(5))
    )
    .addSubcommand((sub) => sub.setName('show').setDescription('Show the current prefix')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'set') {
      const prefix = interaction.options.getString('prefix').trim();
      if (!prefix || /\s/.test(prefix)) {
        return interaction.reply({ embeds: [errorEmbed("Prefix can't be empty or contain spaces.")], ephemeral: true });
      }
      db.prepare('INSERT OR IGNORE INTO guild_config (guild_id) VALUES (?)').run(guildId);
      db.prepare('UPDATE guild_config SET prefix = ? WHERE guild_id = ?').run(prefix, guildId);
      return autoDeleteReply(interaction, { embeds: [successEmbed(`Alright, from now on text commands here start with \`${prefix}\` — try \`${prefix}ping\`.`)] });
    }

    if (sub === 'show') {
      const row = db.prepare('SELECT prefix FROM guild_config WHERE guild_id = ?').get(guildId);
      const prefix = row?.prefix || '!';
      return autoDeleteReply(interaction, { embeds: [successEmbed(`Current prefix is \`${prefix}\``)], ephemeral: true });
    }
  },
};
