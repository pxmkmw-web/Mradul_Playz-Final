const { SlashCommandBuilder, PermissionFlagsBits, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { db, getLevelConfig } = require('../../database/db');
const { successEmbed, errorEmbed } = require('../../utils/permissions');
const { processTemplate } = require('../../utils/template');

const DEFAULT = '🎉 {user.mention} just leveled up to **Level {level}**! Congratulations!';

module.exports = {
  data: new SlashCommandBuilder()
    .setName('levelmessage')
    .setDescription('Configure the level-up message')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('set').setDescription('Open the level-up message editor'))
    .addSubcommand(s => s.setName('remove').setDescription('Remove the custom level-up message and restore the default'))
    .addSubcommand(s => s.setName('preview').setDescription('Preview the current level-up message')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;
    const cfg = getLevelConfig(guildId);

    if (sub === 'set') {
      const modal = new ModalBuilder().setCustomId('levelmsg_setmessage').setTitle('Level-Up Message');
      const fields = [
        { id: 'msgBefore', label: 'Message before the embed (optional)', value: null },
        { id: 'title', label: 'Embed title (optional)', value: cfg?.level_title },
        { id: 'description', label: 'Embed description', value: cfg?.level_message || DEFAULT, style: TextInputStyle.Paragraph },
        { id: 'thumbnail', label: 'Thumbnail: {user.avatar}/{server.icon}/URL', value: cfg?.level_thumbnail },
        { id: 'footer', label: 'Footer text (optional)', value: cfg?.level_footer },
      ];
      for (const f of fields) {
        const input = new TextInputBuilder().setCustomId(f.id).setLabel(f.label).setStyle(f.style || TextInputStyle.Short).setRequired(false).setMaxLength(f.id === 'description' ? 2000 : 200);
        if (f.value) input.setValue(String(f.value).slice(0, f.id === 'description' ? 2000 : 200));
        modal.addComponents(new ActionRowBuilder().addComponents(input));
      }
      return interaction.showModal(modal);
    }

    if (sub === 'remove') {
      if (!cfg?.level_message) {
        return interaction.reply({ embeds: [errorEmbed('There is no custom level-up message to remove. The default is already active.')], ephemeral: true });
      }
      db.prepare('UPDATE level_config SET level_message = NULL, level_title = NULL, level_thumbnail = NULL, level_footer = NULL WHERE guild_id = ?').run(guildId);
      return interaction.reply({ embeds: [successEmbed(`Custom level-up message removed. Reverted to default:\n*${DEFAULT}*`)] });
    }

    if (sub === 'preview') {
      const vars = {
        'user.mention': `<@${interaction.user.id}>`,
        user: interaction.user.username,
        'user.avatar': interaction.user.displayAvatarURL({ size: 256 }),
        level: '5',
        server: interaction.guild.name,
        'server.icon': interaction.guild.iconURL({ size: 256 }) || '',
      };
      const desc = processTemplate(cfg?.level_message || DEFAULT, vars);
      const title = cfg?.level_title ? processTemplate(cfg.level_title, vars) : undefined;
      const footer = cfg?.level_footer ? processTemplate(cfg.level_footer, vars) : undefined;
      const thumb = cfg?.level_thumbnail ? processTemplate(cfg.level_thumbnail, vars) : undefined;

      const embed = { color: 0x5865f2, title, description: desc, thumbnail: thumb ? { url: thumb } : undefined, footer: footer ? { text: footer } : undefined };
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
};
