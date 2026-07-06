const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getGuildConfig } = require('../../database/db');

const CATEGORY_LABELS = {
  automod: '🛡️ Auto-Moderation',
  autoresponder: '💬 Auto-Responder',
  config: '⚙️ Config',
  counting: '🔢 Counting Game',
  economy: '💰 Economy',
  giveaway: '🎉 Giveaways',
  invites: '📨 Invite Tracking',
  leveling: '📈 Leveling',
  moderation: '🔨 Moderation',
  roles: '👋 Roles & Welcome',
  tickets: '🎫 Tickets & Panels',
  utility: '🧰 Utility',
};

/** Builds a plain-English usage line for a command, e.g. "ban <user> [reason]". */
function usageLine(commandData) {
  const opts = commandData.options || [];
  const isSubcommandContainer = opts.length > 0 && (opts[0].type === 1 || opts[0].type === 2);
  if (isSubcommandContainer) {
    const parts = opts.map((o) => (o.type === 2 ? `${o.name} <...>` : o.name));
    return `${commandData.name} <${parts.join('|')}>`;
  }
  const parts = opts.map((o) => (o.required ? `<${o.name}>` : `[${o.name}]`));
  return `${commandData.name}${parts.length ? ' ' + parts.join(' ') : ''}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('See everything I can do')
    .addStringOption((opt) =>
      opt
        .setName('category')
        .setDescription('Show commands in one category')
        .setRequired(false)
        .addChoices(...Object.entries(CATEGORY_LABELS).map(([value, name]) => ({ name, value })))
    )
    .addStringOption((opt) => opt.setName('command').setDescription('Look up one specific command by name').setRequired(false)),

  async execute(interaction) {
    const guildId = interaction.guild.id;
    const prefix = getGuildConfig(guildId)?.prefix || '!';
    const commands = [...interaction.client.commands.values()];

    const commandName = interaction.options.getString('command')?.toLowerCase().replace(/^\//, '');
    if (commandName) {
      const cmd = interaction.client.commands.get(commandName);
      if (!cmd) {
        return interaction.reply({ content: "I couldn't find a command with that name.", ephemeral: true });
      }
      const data = cmd.data.toJSON();
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`/${data.name}`)
        .setDescription(data.description || 'No description.')
        .addFields(
          { name: 'Slash usage', value: `\`/${usageLine(data)}\``, inline: false },
          { name: 'Prefix usage', value: `\`${prefix}${usageLine(data)}\``, inline: false }
        );
      if (data.default_member_permissions) embed.setFooter({ text: 'Requires a moderator/admin permission to use.' });
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    const category = interaction.options.getString('category');
    if (category) {
      const inCategory = commands.filter((c) => c.category === category).sort((a, b) => a.data.name.localeCompare(b.data.name));
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(CATEGORY_LABELS[category] || category)
        .setDescription(
          inCategory
            .map((c) => `**/${c.data.name}** \`(${prefix}${c.data.name})\` — ${c.data.description}`)
            .join('\n') || 'No commands in this category yet.'
        )
        .setFooter({ text: `Use /help command:<name> for full usage on any of these.` });
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // Overview
    const byCategory = {};
    for (const c of commands) {
      (byCategory[c.category] ||= []).push(c);
    }
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('Everything I can do')
      .setDescription(
        `I've got **${commands.length} commands**. Use \`/\` slash commands, or type with the prefix \`${prefix}\` (e.g. \`${prefix}ping\`) — both work everywhere the prefix isn't ignored.\n\n` +
          `Run \`/help category:<name>\` to see commands in a category, or \`/help command:<name>\` for full usage on one.`
      )
      .addFields(
        Object.entries(byCategory).map(([cat, list]) => ({
          name: CATEGORY_LABELS[cat] || cat,
          value: `${list.length} command${list.length === 1 ? '' : 's'}`,
          inline: true,
        }))
      );
    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
