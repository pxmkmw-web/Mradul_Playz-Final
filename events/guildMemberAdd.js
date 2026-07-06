const { Events, EmbedBuilder } = require('discord.js');
const { db, getGuildConfig, getAutomodConfig } = require('../database/db');
const { processTemplate } = require('../utils/template');
const { resolveInviter } = require('../utils/inviteTracker');

const joinTracker = new Map();
const RAID_JOIN_COUNT = 10;
const RAID_WINDOW_MS = 10000;
const DEFAULT_WELCOME = '👋 Welcome {user.mention} to **{server}**! You are member #{membercount}.';

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(member) {
    const guildId = member.guild.id;
    const config = getGuildConfig(guildId);
    const automod = getAutomodConfig(guildId);

    // Raid protection
    if (automod.raidprotection) {
      const now = Date.now();
      const joins = joinTracker.get(guildId) || [];
      joins.push(now);
      const recent = joins.filter(t => now - t < RAID_WINDOW_MS);
      joinTracker.set(guildId, recent);
      if (recent.length >= RAID_JOIN_COUNT) {
        await member.kick('Auto-mod: raid protection').catch(() => {});
        return;
      }
    }

    // Welcome message using custom template
    if (config?.welcome_channel) {
      const ch = member.guild.channels.cache.get(config.welcome_channel);
      if (ch) {
        const vars = {
          'user.mention': `<@${member.user.id}>`,
          user: member.user.username,
          'user.avatar': member.user.displayAvatarURL({ size: 256 }),
          server: member.guild.name,
          'server.membercount': member.guild.memberCount,
          membercount: member.guild.memberCount,
          'server.icon': member.guild.iconURL({ size: 256 }) || '',
        };
        const description = processTemplate(config.welcome_message || DEFAULT_WELCOME, vars);
        const title = config.welcome_title ? processTemplate(config.welcome_title, vars) : undefined;
        const footer = config.welcome_footer ? processTemplate(config.welcome_footer, vars) : undefined;
        const thumbnail = config.welcome_thumbnail ? processTemplate(config.welcome_thumbnail, vars) : vars['user.avatar'];
        const before = config.welcome_before ? processTemplate(config.welcome_before, vars) : undefined;

        const embed = new EmbedBuilder().setColor(0x57f287).setDescription(description).setTimestamp();
        if (title) embed.setTitle(title);
        if (footer) embed.setFooter({ text: footer });
        if (thumbnail) embed.setThumbnail(thumbnail);

        await ch.send({ content: before, embeds: [embed] }).catch(() => {});
      }
    }

    // Invite tracking
    const inviteCfg = db.prepare('SELECT * FROM invite_config WHERE guild_id = ?').get(guildId);
    if (inviteCfg?.enabled) {
      const inviter = await resolveInviter(member.guild).catch(() => null);
      if (inviter && !inviter.bot) {
        db.prepare('INSERT OR IGNORE INTO invites (guild_id, user_id, invites) VALUES (?, ?, 0)').run(guildId, inviter.id);
        db.prepare('UPDATE invites SET invites = invites + 1 WHERE guild_id = ? AND user_id = ?').run(guildId, inviter.id);
      }
      if (inviteCfg.channel_id) {
        const ch = member.guild.channels.cache.get(inviteCfg.channel_id);
        if (ch) {
          const totalInvites = inviter ? db.prepare('SELECT invites FROM invites WHERE guild_id = ? AND user_id = ?').get(guildId, inviter.id)?.invites || 0 : 0;
          const vars = {
            'user.mention': `<@${member.user.id}>`,
            user: member.user.username,
            'user.avatar': member.user.displayAvatarURL({ size: 256 }),
            inviter: inviter ? inviter.username : 'someone (unresolved invite)',
            'inviter.mention': inviter ? `<@${inviter.id}>` : 'someone',
            invites: totalInvites,
            server: member.guild.name,
            'server.icon': member.guild.iconURL({ size: 256 }) || '',
            'server.membercount': member.guild.memberCount,
          };
          const DEFAULT_INVITE_MSG = '{user.mention} joined using {inviter.mention}\'s invite! They now have **{invites}** invites.';
          await ch.send(processTemplate(inviteCfg.message || DEFAULT_INVITE_MSG, vars)).catch(() => {});
        }
      }
    }

    // Autorole(s)
    const autoroleRows = db.prepare('SELECT role_id FROM autoroles WHERE guild_id = ?').all(guildId);
    const botAutoroleRows = db.prepare('SELECT role_id FROM bot_autoroles WHERE guild_id = ?').all(guildId);
    const roleIds = (member.user.bot ? botAutoroleRows : autoroleRows).map((r) => r.role_id);
    for (const roleId of roleIds) {
      const role = member.guild.roles.cache.get(roleId);
      if (role) await member.roles.add(role).catch(() => {});
    }
    // Legacy single-role config, kept for backwards compatibility
    if (config?.autorole_id && !member.user.bot) {
      const role = member.guild.roles.cache.get(config.autorole_id);
      if (role) await member.roles.add(role).catch(() => {});
    }
  },
};
