const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { db, getGuildConfig } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');
const { processTemplate } = require('../../utils/template');

const DEFAULT = '👋 Welcome {user.mention} to **{server}**! You are member #{server.membercount}.';

module.exports = {
  data: new SlashCommandBuilder()
    .setName('welcomemessage')
    .setDescription('Configure the welcome message')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('set').setDescription('Open the welcome message editor'))
    .addSubcommand(s => s.setName('remove').setDescription('Remove the custom welcome message and restore the default'))
    .addSubcommand(s => s.setName('preview').setDescription('Preview the current welcome message'))
    .addSubcommand(s => s.setName('channel')
      .setDescription('Set the welcome channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel for welcome messages').addChannelTypes(ChannelType.GuildText).setRequired(true))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;
    const cfg = getGuildConfig(guildId);

    if (sub === 'set') {
      const modal = new ModalBuilder().setCustomId('welcomemsg_setmessage').setTitle('Welcome Message');
      const fields = [
        { id: 'msgBefore', label: 'Message before the embed (optional)', value: null },
        { id: 'title', label: 'Embed title (optional)', value: cfg?.welcome_title },
        { id: 'description', label: 'Embed description', value: cfg?.welcome_message || DEFAULT, style: TextInputStyle.Paragraph },
        { id: 'thumbnail', label: 'Thumbnail: {user.avatar}/{server.icon}/URL', value: cfg?.welcome_thumbnail || '{user.avatar}' },
        { id: 'footer', label: 'Footer text (optional)', value: cfg?.welcome_footer },
      ];
      for (const f of fields) {
        const input = new TextInputBuilder().setCustomId(f.id).setLabel(f.label).setStyle(f.style || TextInputStyle.Short).setRequired(false).setMaxLength(f.id === 'description' ? 2000 : 200);
        if (f.value) input.setValue(String(f.value).slice(0, f.id === 'description' ? 2000 : 200));
        modal.addComponents(new ActionRowBuilder().addComponents(input));
      }
      return interaction.showModal(modal);
    }

    if (sub === 'remove') {
      if (!cfg?.welcome_message) {
        return interaction.reply({ embeds: [errorEmbed("There's no custom welcome message to remove. The default message is already active.")], ephemeral: true });
      }
      db.prepare('UPDATE guild_config SET welcome_message = NULL, welcome_title = NULL, welcome_thumbnail = NULL, welcome_footer = NULL WHERE guild_id = ?').run(guildId);
      return interaction.reply({ embeds: [successEmbed(`Your custom welcome message has been removed. The default message has been restored:\n*${DEFAULT}*`)] });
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
      const desc = processTemplate(cfg?.welcome_message || DEFAULT, vars);
      const title = cfg?.welcome_title ? processTemplate(cfg.welcome_title, vars) : undefined;
      const footer = cfg?.welcome_footer ? processTemplate(cfg.welcome_footer, vars) : undefined;
      const thumb = cfg?.welcome_thumbnail ? processTemplate(cfg.welcome_thumbnail, vars) : vars['user.avatar'];
      const ch = cfg?.welcome_channel ? `<#${cfg.welcome_channel}>` : '❌ Not set — use `/welcomemessage channel`';

      const embed = { color: 0x57f287, title, description: desc, thumbnail: thumb ? { url: thumb } : undefined, footer: footer ? { text: footer } : undefined };
      return interaction.reply({ content: `Channel: ${ch}`, embeds: [embed], ephemeral: true });
    }

    if (sub === 'channel') {
      const channel = interaction.options.getChannel('channel');
      db.prepare('INSERT OR IGNORE INTO guild_config (guild_id) VALUES (?)').run(guildId);
      db.prepare('UPDATE guild_config SET welcome_channel = ? WHERE guild_id = ?').run(channel.id, guildId);
      return interaction.reply({ embeds: [successEmbed(`Welcome messages will now be sent in ${channel}.`)] });
    }
  },
};
