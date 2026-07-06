const { Events, EmbedBuilder } = require('discord.js');
const { getGuildConfig } = require('../database/db');
const { sendLog } = require('../utils/logger');
const { processTemplate } = require('../utils/template');

const DEFAULT_LEAVE = '👋 **{user}** has left **{server}**.';

module.exports = {
  name: Events.GuildMemberRemove,
  async execute(member) {
    const guildId = member.guild.id;
    const config = getGuildConfig(guildId);

    // Custom leave message
    const leaveChannelId = config?.leave_channel;
    if (leaveChannelId) {
      const ch = member.guild.channels.cache.get(leaveChannelId);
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
        const description = processTemplate(config.leave_message || DEFAULT_LEAVE, vars);
        const title = config.leave_title ? processTemplate(config.leave_title, vars) : undefined;
        const footer = config.leave_footer ? processTemplate(config.leave_footer, vars) : undefined;
        const thumbnail = config.leave_thumbnail ? processTemplate(config.leave_thumbnail, vars) : undefined;
        const before = config.leave_before ? processTemplate(config.leave_before, vars) : undefined;

        if (title || footer || thumbnail) {
          const embed = new EmbedBuilder().setColor(0xed4245).setDescription(description).setTimestamp();
          if (title) embed.setTitle(title);
          if (footer) embed.setFooter({ text: footer });
          if (thumbnail) embed.setThumbnail(thumbnail);
          await ch.send({ content: before, embeds: [embed] }).catch(() => {});
        } else {
          await ch.send(before ? `${before}\n${description}` : description).catch(() => {});
        }
      }
    }

    // General log
    const logEmbed = new EmbedBuilder().setColor(0xed4245).setTitle('👋 Member Left')
      .setThumbnail(member.user.displayAvatarURL())
      .addFields(
        { name: 'User', value: `${member.user.tag} (<@${member.user.id}>)`, inline: true },
        { name: 'Joined', value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp/1000)}:R>` : 'Unknown', inline: true },
        { name: 'Members', value: `${member.guild.memberCount}`, inline: true }
      ).setTimestamp();
    await sendLog(member.client, guildId, logEmbed);
  },
};
