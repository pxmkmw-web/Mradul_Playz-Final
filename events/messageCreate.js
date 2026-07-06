const { Events, EmbedBuilder } = require('discord.js');
const { db, getAutomodConfig, getGuildConfig, getLevelConfig, xpForLevel } = require('../database/db');
const { BUILT_IN_BAD_WORDS } = require('../utils/badWords');
const pending = require('../utils/awaitingMessage');
const { buildShimInteraction, LegacyUsageError } = require('../utils/legacyCommand');
const { processTemplate } = require('../utils/template');

const spamTracker = new Map();
const SPAM_THRESHOLD = 5;
const SPAM_WINDOW_MS = 3000;
const URL_REGEX = /https?:\/\/[^\s]+/i;
const INVITE_REGEX = /discord\.gg\/|discord\.com\/invite\//i;

module.exports = {
  name: Events.MessageCreate,
  async execute(message) {
    if (message.author.bot || !message.guild) return;

    const guildId = message.guild.id;
    const userId = message.author.id;
    const member = message.member || await message.guild.members.fetch(userId).catch(() => null);

    // ── Bypass role check ────────────────────────────────────────────
    const cfg = getGuildConfig(guildId);
    const hasBypass = cfg?.bypass_role_id && member?.roles?.cache?.has(cfg.bypass_role_id);

    // ================================================================
    // PENDING "next message" capture (levelmessage, welcomemessage, leavemessage)
    // ================================================================
    const pendingKey = `${guildId}:${userId}`;
    if (pending.has(pendingKey)) {
      const { type } = pending.get(pendingKey);
      pending.delete(pendingKey);

      if (message.content.toLowerCase() === 'cancel') {
        await message.reply({ content: '❌ Setup has been cancelled.', allowedMentions: { repliedUser: false } });
        return;
      }

      const content = message.content;

      if (type === 'levelMessage') {
        db.prepare('INSERT OR IGNORE INTO level_config (guild_id) VALUES (?)').run(guildId);
        db.prepare('UPDATE level_config SET level_message = ? WHERE guild_id = ?').run(content, guildId);
        await message.reply({ content: `✅ Your level-up message has been updated successfully!\nPreview: ${content.replaceAll('{user.mention}', `<@${userId}>`).replaceAll('{user}', message.author.username).replaceAll('{level}', '5')}`, allowedMentions: { repliedUser: false } });
      }

      if (type === 'welcomeMessage') {
        db.prepare('INSERT OR IGNORE INTO guild_config (guild_id) VALUES (?)').run(guildId);
        db.prepare('UPDATE guild_config SET welcome_message = ? WHERE guild_id = ?').run(content, guildId);
        await message.reply({ content: `✅ Your welcome message has been updated successfully!\nPreview: ${content.replaceAll('{user.mention}', `<@${userId}>`).replaceAll('{user}', message.author.username).replaceAll('{server}', message.guild.name)}`, allowedMentions: { repliedUser: false } });
      }

      if (type === 'leaveMessage') {
        db.prepare('INSERT OR IGNORE INTO guild_config (guild_id) VALUES (?)').run(guildId);
        db.prepare('UPDATE guild_config SET leave_message = ? WHERE guild_id = ?').run(content, guildId);
        await message.reply({ content: `✅ Your leave message has been updated successfully!\nPreview: ${content.replaceAll('{user.mention}', `<@${userId}>`).replaceAll('{user}', message.author.username).replaceAll('{server}', message.guild.name)}`, allowedMentions: { repliedUser: false } });
      }

      if (type === 'inviteMessage') {
        db.prepare('INSERT OR IGNORE INTO invite_config (guild_id) VALUES (?)').run(guildId);
        db.prepare('UPDATE invite_config SET message = ? WHERE guild_id = ?').run(content, guildId);
        await message.reply({ content: `✅ Your invite join message has been updated successfully!\nPreview: ${content.replaceAll('{user.mention}', `<@${userId}>`).replaceAll('{user}', message.author.username).replaceAll('{inviter.mention}', `<@${userId}>`).replaceAll('{inviter}', message.author.username).replaceAll('{invites}', '3').replaceAll('{server}', message.guild.name)}`, allowedMentions: { repliedUser: false } });
      }

      return; // don't continue to automod/leveling for this message
    }

    // ================================================================
    // PREFIX TEXT COMMANDS (e.g. "!ping") — mirrors slash commands
    // ================================================================
    const prefix = cfg?.prefix || '!';
    if (message.content.startsWith(prefix) && message.content.length > prefix.length) {
      const ignored = db.prepare('SELECT 1 FROM ignored_channels WHERE guild_id = ? AND channel_id = ?').get(guildId, message.channel.id);
      if (!ignored) {
        const withoutPrefix = message.content.slice(prefix.length).trim();
        const [rawName, ...args] = withoutPrefix.split(/\s+/).filter(Boolean);
        const command = rawName ? message.client.commands.get(rawName.toLowerCase()) : null;

        if (command) {
          const commandData = command.data.toJSON();

          // Replicate Discord's own default_member_permissions gate, since text
          // commands bypass Discord's built-in slash-command permission check.
          if (commandData.default_member_permissions) {
            const required = BigInt(commandData.default_member_permissions);
            if (!member?.permissions.has(required)) {
              await message.reply({ content: "🚫 You don't have permission to use that command.", allowedMentions: { repliedUser: false } });
              return;
            }
          }

          try {
            const shim = await buildShimInteraction(message, commandData, args);
            await command.execute(shim);
          } catch (err) {
            if (err instanceof LegacyUsageError) {
              await message.reply({ content: `⚠️ ${err.message}\nTip: \`/${command.data.name}\` walks you through it if the text version is fiddly.`, allowedMentions: { repliedUser: false } }).catch(() => {});
            } else {
              console.error(`[prefix command] ${rawName}:`, err);
              await message.reply({ content: '⚠️ An unexpected error occurred while running that command.', allowedMentions: { repliedUser: false } }).catch(() => {});
            }
          }
          return; // command messages skip automod/leveling below
        }
      }
    }

    // ================================================================
    // 1. AFK clear
    // ================================================================
    const afkRow = db.prepare('SELECT * FROM afk WHERE user_id = ? AND guild_id = ?').get(userId, guildId);
    if (afkRow) {
      db.prepare('DELETE FROM afk WHERE user_id = ? AND guild_id = ?').run(userId, guildId);
      const msg = await message.channel.send(`👋 Welcome back ${message.author}! I've removed your AFK status.`).catch(() => null);
      if (msg) setTimeout(() => msg.delete().catch(() => {}), 5000);
    }

    // ================================================================
    // 2. AFK ping detection
    // ================================================================
    if (message.mentions.users.size > 0) {
      for (const [mentionedId, mentionedUser] of message.mentions.users) {
        if (afkRow && mentionedId === userId) continue;
        const mentionedAfk = db.prepare('SELECT * FROM afk WHERE user_id = ? AND guild_id = ?').get(mentionedId, guildId);
        if (mentionedAfk) {
          await message.delete().catch(() => {});
          const notice = await message.channel.send(
            `⚠️ **${mentionedUser.username}** is AFK: *${mentionedAfk.reason}* (set <t:${Math.floor(mentionedAfk.set_at/1000)}:R>)\nPlease don't ping them.`
          ).catch(() => null);
          if (notice) setTimeout(() => notice.delete().catch(() => {}), 8000);
          return;
        }
      }
    }

    // ================================================================
    // 3. Auto-moderation (skipped for bypass role users)
    // ================================================================
    if (!hasBypass) {
      const automod = getAutomodConfig(guildId);

      if (automod.antispam) {
        const key = `${guildId}-${userId}`;
        const now = Date.now();
        const entry = spamTracker.get(key) || { count: 0, firstMs: now };
        entry.count = (now - entry.firstMs < SPAM_WINDOW_MS) ? entry.count + 1 : 1;
        if (entry.count === 1) entry.firstMs = now;
        spamTracker.set(key, entry);
        if (entry.count >= SPAM_THRESHOLD) {
          spamTracker.delete(key);
          await message.delete().catch(() => {});
          if (member?.moderatable) await member.timeout(30_000, 'Auto-mod: spam').catch(() => {});
          const w = await message.channel.send(`🚫 ${message.author} — slow down! Auto-muted for 30s.`).catch(() => null);
          if (w) setTimeout(() => w.delete().catch(() => {}), 5000);
          return;
        }
      }

      if (automod.antiinvite && INVITE_REGEX.test(message.content)) {
        await message.delete().catch(() => {});
        const w = await message.channel.send(`🚫 ${message.author} — Discord invite links are not allowed.`).catch(() => null);
        if (w) setTimeout(() => w.delete().catch(() => {}), 5000);
        return;
      }

      if (automod.antilink && URL_REGEX.test(message.content)) {
        const whitelisted = automod.link_whitelist_channel && message.channel.id === automod.link_whitelist_channel;
        if (!whitelisted) {
          await message.delete().catch(() => {});
          const w = await message.channel.send(`🚫 ${message.author} — links are not allowed here.`).catch(() => null);
          if (w) setTimeout(() => w.delete().catch(() => {}), 5000);
          return;
        }
      }

      if (automod.wordfilter) {
        const customWords = db.prepare('SELECT word FROM word_filter_list WHERE guild_id = ?').all(guildId).map(w => w.word);
        const allWords = [...BUILT_IN_BAD_WORDS, ...customWords];
        const lower = message.content.toLowerCase();
        if (allWords.some(w => lower.includes(w))) {
          await message.delete().catch(() => {});
          const warn = await message.channel.send(`🚫 ${message.author} — your message contained a filtered word.`).catch(() => null);
          if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);
          return;
        }
      }

      if (automod.capsfilter && message.content.length > 10) {
        const letters = message.content.replace(/[^a-zA-Z]/g, '');
        if (letters.length > 5) {
          const upperPct = (message.content.replace(/[^A-Z]/g, '').length / letters.length) * 100;
          if (upperPct >= (automod.caps_threshold || 70)) {
            await message.delete().catch(() => {});
            const w = await message.channel.send(`🚫 ${message.author} — please avoid excessive caps.`).catch(() => null);
            if (w) setTimeout(() => w.delete().catch(() => {}), 5000);
            return;
          }
        }
      }

      if (automod.mentionspam) {
        const count = message.mentions.users.size + message.mentions.roles.size;
        if (count >= (automod.mention_limit || 5)) {
          await message.delete().catch(() => {});
          if (member?.moderatable) await member.timeout(60_000, 'Auto-mod: mention spam').catch(() => {});
          const w = await message.channel.send(`🚫 ${message.author} — mention spam is not allowed.`).catch(() => null);
          if (w) setTimeout(() => w.delete().catch(() => {}), 5000);
          return;
        }
      }
    }

    // ================================================================
    // 4. Auto-responder
    // ================================================================
    const responders = db.prepare('SELECT trigger, response FROM autoresponders WHERE guild_id = ?').all(guildId);
    const lowerContent = message.content.toLowerCase();
    for (const ar of responders) {
      if (lowerContent.includes(ar.trigger)) {
        await message.channel.send(ar.response).catch(() => {});
        break;
      }
    }

    // ================================================================
    // 4.7. Counting game
    // ================================================================
    const countingCfg = db.prepare('SELECT * FROM counting_config WHERE guild_id = ? AND active = 1').get(guildId);
    if (countingCfg && countingCfg.channel_id === message.channel.id) {
      const content = message.content.trim();
      const expected = countingCfg.current_count + 1;
      const isValidNumber = /^\d+$/.test(content);

      if (message.author.id === countingCfg.last_user_id) {
        await message.delete().catch(() => {});
        const warn = await message.channel.send(`${message.author}, someone else has to count next — you can't go twice in a row.`).catch(() => null);
        if (warn) setTimeout(() => warn.delete().catch(() => {}), 6000);
      } else if (!isValidNumber || parseInt(content, 10) !== expected) {
        await message.delete().catch(() => {});
        const highScore = Math.max(countingCfg.high_score || 0, countingCfg.current_count);
        db.prepare('UPDATE counting_config SET current_count = 0, last_user_id = NULL, high_score = ? WHERE guild_id = ?').run(highScore, guildId);
        const warn = await message.channel.send(`${message.author} broke the count at ${countingCfg.current_count}! Next number was **${expected}**. Starting back over from 1.`).catch(() => null);
        if (warn) setTimeout(() => warn.delete().catch(() => {}), 8000);
      } else {
        db.prepare('UPDATE counting_config SET current_count = ?, last_user_id = ? WHERE guild_id = ?').run(expected, message.author.id, guildId);
        await message.react('✅').catch(() => {});
      }
      return; // counting channel messages don't go through automod/leveling below
    }

    // ================================================================
    // 4.5. Work session progress
    // ================================================================
    const session = db.prepare('SELECT * FROM work_sessions WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
    if (session) {
      const done = session.done + 1;
      if (done >= session.needed) {
        const pay = Math.floor(Math.random() * (session.pay_max - session.pay_min + 1)) + session.pay_min;
        const currency = getGuildConfig(guildId)?.currency_name || 'coins';
        db.prepare('INSERT OR IGNORE INTO economy (guild_id, user_id) VALUES (?, ?)').run(guildId, userId);
        db.prepare('UPDATE economy SET wallet = wallet + ? WHERE guild_id = ? AND user_id = ?').run(pay, guildId, userId);
        db.prepare('DELETE FROM work_sessions WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
        db.prepare("INSERT OR REPLACE INTO economy_cooldowns (guild_id, user_id, type, expires_at) VALUES (?, ?, 'work', ?)").run(guildId, userId, Date.now() + 86400000);
        message.channel.send(`${message.author} finished their shift as a **${session.job}** and got paid **${pay} ${currency}**. Nice work — see you tomorrow.`).catch(() => {});
      } else {
        db.prepare('UPDATE work_sessions SET done = ? WHERE guild_id = ? AND user_id = ?').run(done, guildId, userId);
      }
    }

    // ================================================================
    // 5. Leveling — +1 XP per message
    // ================================================================
    const levelCfg = getLevelConfig(guildId);
    if (levelCfg.enabled) {
      let row = db.prepare('SELECT * FROM levels WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
      if (!row) {
        db.prepare('INSERT OR IGNORE INTO levels (guild_id, user_id) VALUES (?, ?)').run(guildId, userId);
        row = { xp: 0, level: 0 };
      }
      const newXp = (row.xp || 0) + 1;
      let newLevel = row.level || 0;
      while (xpForLevel(newLevel + 1) <= newXp) newLevel++;
      db.prepare('UPDATE levels SET xp = ?, level = ? WHERE guild_id = ? AND user_id = ?').run(newXp, newLevel, guildId, userId);

      if (newLevel > (row.level || 0)) {
        const DEFAULT_MSG = `🎉 {user.mention} just leveled up to **Level {level}**! Congratulations!`;
        const vars = {
          'user.mention': `<@${userId}>`,
          user: message.author.username,
          'user.avatar': message.author.displayAvatarURL({ size: 256 }),
          level: newLevel,
          server: message.guild.name,
          'server.icon': message.guild.iconURL({ size: 256 }) || '',
        };
        const description = require('../utils/template').processTemplate(levelCfg.level_message || DEFAULT_MSG, vars);
        const title = levelCfg.level_title ? require('../utils/template').processTemplate(levelCfg.level_title, vars) : undefined;
        const footer = levelCfg.level_footer ? require('../utils/template').processTemplate(levelCfg.level_footer, vars) : undefined;
        const thumbnail = levelCfg.level_thumbnail ? require('../utils/template').processTemplate(levelCfg.level_thumbnail, vars) : undefined;
        const before = levelCfg.level_before ? require('../utils/template').processTemplate(levelCfg.level_before, vars) : undefined;

        const targetChannel = levelCfg.channel_id
          ? message.guild.channels.cache.get(levelCfg.channel_id)
          : message.channel;

        if (targetChannel) {
          if (title || footer || thumbnail) {
            const { EmbedBuilder } = require('discord.js');
            const embed = new EmbedBuilder().setColor(0x5865f2).setDescription(description);
            if (title) embed.setTitle(title);
            if (footer) embed.setFooter({ text: footer });
            if (thumbnail) embed.setThumbnail(thumbnail);
            await targetChannel.send({ content: before, embeds: [embed] }).catch(() => {});
          } else {
            await targetChannel.send(before ? `${before}\n${description}` : description).catch(() => {});
          }
        }
      }
    }
  },
};
