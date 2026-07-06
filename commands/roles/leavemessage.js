const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { db, getGuildConfig } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');
const { processTemplate } = require('../../utils/template');

const DEFAULT = '👋 **{user}** has left **{server}**.';

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leavemessage')
    .setDescription('Configure the leave message')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('set').setDescription('Open the leave message editor'))
    .addSubcommand(s => s.setName('remove').setDescription('Remove the custom leave message and restore the default'))
    .addSubcommand(s => s.setName('preview').setDescription('Preview the current leave message'))
    .addSubcommand(s => s.setName('channel')
      .setDescription('Set the channel for leave messages')
      .addChannelOption(o => o.setName('channel').setDescription('Channel for leave messages').addChannelTypes(ChannelType.GuildText).setRequired(true))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;
    const cfg = getGuildConfig(guildId);

    if (sub === 'set') {
      const modal = new ModalBuilder().setCustomId('leavemsg_setmessage').setTitle('Leave Message');
      const fields = [
        { id: 'msgBefore', label: 'Message before the embed (optional)', value: null },
        { id: 'title', label: 'Embed title (optional)', value: cfg?.leave_title },
        { id: 'description', label: 'Embed description', value: cfg?.leave_message || DEFAULT, style: TextInputStyle.Paragraph },
        { id: 'thumbnail', label: 'Thumbnail: {user.avatar}/{server.icon}/URL', value: cfg?.leave_thumbnail || '{user.avatar}' },
        { id: 'footer', label: 'Footer text (optional)', value: cfg?.leave_footer },
      ];
      for (const f of fields) {
        const input = new TextInputBuilder().setCustomId(f.id).setLabel(f.label).setStyle(f.style || TextInputStyle.Short).setRequired(false).setMaxLength(f.id === 'description' ? 2000 : 200);
        if (f.value) input.setValue(String(f.value).slice(0, f.id === 'description' ? 2000 : 200));
        modal.addComponents(new ActionRowBuilder().addComponents(input));
      }
      return interaction.showModal(modal);
    }

    if (sub === 'remove') {
      if (!cfg?.leave_message) {
        return interaction.reply({ embeds: [errorEmbed("There's no custom leave message to remove. The default message is already in use.")], ephemeral: true });
      }
      db.prepare('UPDATE guild_config SET leave_message = NULL, leave_title = NULL, leave_thumbnail = NULL, leave_footer = NULL WHERE guild_id = ?').run(guildId);
      return interaction.reply({ embeds: [successEmbed(`Your custom leave message has been removed. The default message has been restored:\n*${DEFAULT}*`)] });
    }

    if (sub === 'preview') {
      const vars = {
        'user.mention': `<@${interaction.user.id}>`,
        user: interaction.user.username,
        'user.avatar': interaction.user.displayAvatarURL({ size: 256 }),
        server: interaction.guild.name,
        'server.membercount': interaction.guild.memberCount,
        'server.icon': interaction.guild.iconURL({ size: 256 }) || '',
      };
      const desc = processTemplate(cfg?.leave_message || DEFAULT, vars);
      const title = cfg?.leave_title ? processTemplate(cfg.leave_title, vars) : undefined;
      const footer = cfg?.leave_footer ? processTemplate(cfg.leave_footer, vars) : undefined;
      const thumb = cfg?.leave_thumbnail ? processTemplate(cfg.leave_thumbnail, vars) : vars['user.avatar'];
      const ch = cfg?.leave_channel ? `<#${cfg.leave_channel}>` : '❌ Not set — use `/leavemessage channel`';

      const embed = { color: 0xed4245, title, description: desc, thumbnail: thumb ? { url: thumb } : undefined, footer: footer ? { text: footer } : undefined };
      return interaction.reply({ content: `Channel: ${ch}`, embeds: [embed], ephemeral: true });
    }

    if (sub === 'channel') {
      const channel = interaction.options.getChannel('channel');
      db.prepare('INSERT OR IGNORE INTO guild_config (guild_id) VALUES (?)').run(guildId);
      db.prepare('UPDATE guild_config SET leave_channel = ? WHERE guild_id = ?').run(channel.id, guildId);
      return interaction.reply({ embeds: [successEmbed(`Leave messages will now be sent in ${channel}.`)] });
    }
  },
};
