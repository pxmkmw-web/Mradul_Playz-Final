const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { db } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');
const { autoDeleteReply } = require('../../utils/autoDelete');
const pending = require('../../utils/awaitingMessage');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('invite')
    .setDescription('Invite tracking')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommandGroup((group) =>
      group
        .setName('tracking')
        .setDescription('Configure invite tracking')
        .addSubcommand((s) => s.setName('channel').setDescription('Set the channel invite-join messages get posted to').addChannelOption((o) => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
        .addSubcommand((s) => s.setName('channelremove').setDescription('Unset the invite tracking channel'))
        .addSubcommand((s) => s.setName('on').setDescription('Turn invite tracking on'))
        .addSubcommand((s) => s.setName('off').setDescription('Turn invite tracking off'))
        .addSubcommand((s) => s.setName('message').setDescription('Set the message posted when someone joins via invite'))
    )
    .addSubcommand((s) => s.setName('user').setDescription("Check a member's invite count").addUserOption((o) => o.setName('user').setDescription('Defaults to yourself').setRequired(false)))
    .addSubcommand((s) =>
      s.setName('add').setDescription("Add to a member's invite count").addUserOption((o) => o.setName('user').setDescription('User').setRequired(true)).addIntegerOption((o) => o.setName('amount').setDescription('Amount to add').setRequired(true).setMinValue(1))
    )
    .addSubcommand((s) =>
      s.setName('delete').setDescription("Remove from a member's invite count").addUserOption((o) => o.setName('user').setDescription('User').setRequired(true)).addIntegerOption((o) => o.setName('amount').setDescription('Amount to remove').setRequired(true).setMinValue(1))
    )
    .addSubcommand((s) => s.setName('clear').setDescription("Reset a member's invite count to 0").addUserOption((o) => o.setName('user').setDescription('User').setRequired(true))),

  async execute(interaction) {
    const group = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (group === 'tracking') {
      db.prepare('INSERT OR IGNORE INTO invite_config (guild_id) VALUES (?)').run(guildId);

      if (sub === 'channel') {
        const channel = interaction.options.getChannel('channel');
        db.prepare('UPDATE invite_config SET channel_id = ? WHERE guild_id = ?').run(channel.id, guildId);
        return autoDeleteReply(interaction, { embeds: [successEmbed(`Invite-join messages will post in ${channel}.`)] });
      }
      if (sub === 'channelremove') {
        db.prepare('UPDATE invite_config SET channel_id = NULL WHERE guild_id = ?').run(guildId);
        return autoDeleteReply(interaction, { embeds: [successEmbed('Invite tracking channel unset.')] });
      }
      if (sub === 'on') {
        db.prepare('UPDATE invite_config SET enabled = 1 WHERE guild_id = ?').run(guildId);
        return autoDeleteReply(interaction, { embeds: [successEmbed('Invite tracking is now on.')] });
      }
      if (sub === 'off') {
        db.prepare('UPDATE invite_config SET enabled = 0 WHERE guild_id = ?').run(guildId);
        return autoDeleteReply(interaction, { embeds: [successEmbed('Invite tracking is now off.')] });
      }
      if (sub === 'message') {
        pending.set(`${guildId}:${interaction.user.id}`, { type: 'inviteMessage' });
        return interaction.reply({
          content:
            "Type the message you want posted when someone joins through an invite. You can use `{user}`, `{user.mention}`, `{user.avatar}`, `{inviter}`, `{inviter.mention}`, `{invites}`, `{server}`, `{server.icon}`, `{server.membercount}`.\nType `cancel` to back out.",
          ephemeral: true,
        });
      }
      return;
    }

    if (sub === 'user') {
      const target = interaction.options.getUser('user') || interaction.user;
      const row = db.prepare('SELECT invites FROM invites WHERE guild_id = ? AND user_id = ?').get(guildId, target.id);
      return interaction.reply(`${target.id === interaction.user.id ? 'You have' : `${target.username} has`} **${row?.invites || 0}** invite${(row?.invites || 0) === 1 ? '' : 's'}.`);
    }

    if (sub === 'add' || sub === 'delete') {
      const target = interaction.options.getUser('user');
      const amount = interaction.options.getInteger('amount');
      db.prepare('INSERT OR IGNORE INTO invites (guild_id, user_id, invites) VALUES (?, ?, 0)').run(guildId, target.id);
      const delta = sub === 'add' ? amount : -amount;
      db.prepare('UPDATE invites SET invites = MAX(0, invites + ?) WHERE guild_id = ? AND user_id = ?').run(delta, guildId, target.id);
      const row = db.prepare('SELECT invites FROM invites WHERE guild_id = ? AND user_id = ?').get(guildId, target.id);
      return autoDeleteReply(interaction, { embeds: [successEmbed(`${target.username} now has **${row.invites}** invites.`)] });
    }

    if (sub === 'clear') {
      const target = interaction.options.getUser('user');
      db.prepare('INSERT OR REPLACE INTO invites (guild_id, user_id, invites) VALUES (?, ?, 0)').run(guildId, target.id);
      return autoDeleteReply(interaction, { embeds: [successEmbed(`${target.username}'s invites have been reset to 0.`)] });
    }
  },
};
