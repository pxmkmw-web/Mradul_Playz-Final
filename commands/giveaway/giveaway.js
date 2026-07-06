const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const ms = require('ms');
const { db } = require('../../database/db');
const { errorEmbed, successEmbed } = require('../../utils/permissions');

function buildEmbed(prize, winners, endsAt, hostId, entryCount = 0) {
  return new EmbedBuilder().setColor(0xf1c40f).setTitle('🎉 GIVEAWAY 🎉')
    .setDescription(`**Prize:** ${prize}\n\nClick the button below to enter!`)
    .addFields(
      { name: '🏆 Winners', value: `${winners}`, inline: true },
      { name: '⏰ Ends', value: `<t:${Math.floor(endsAt/1000)}:R>`, inline: true },
      { name: '🎟️ Host', value: `<@${hostId}>`, inline: true }
    )
    .setFooter({ text: `${entryCount} entries` }).setTimestamp(endsAt);
}

module.exports = {
  data: new SlashCommandBuilder().setName('giveaway').setDescription('Manage giveaways')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub => sub.setName('create').setDescription('Start a giveaway')
      .addStringOption(o => o.setName('prize').setDescription('Prize').setRequired(true))
      .addIntegerOption(o => o.setName('winners').setDescription('Number of winners').setMinValue(1).setMaxValue(20).setRequired(true))
      .addStringOption(o => o.setName('ends').setDescription('Duration e.g. 10m 1h 1d 1w').setRequired(true)))
    .addSubcommand(sub => sub.setName('end').setDescription('End a giveaway early')
      .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true)))
    .addSubcommand(sub => sub.setName('reroll').setDescription('Reroll winners')
      .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true)))
    .addSubcommand(sub => sub.setName('delete').setDescription('Delete a giveaway')
      .addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'create') {
      const prize = interaction.options.getString('prize');
      const winners = interaction.options.getInteger('winners');
      const endsStr = interaction.options.getString('ends');
      const durationMs = ms(endsStr);
      if (!durationMs) return interaction.reply({ embeds: [errorEmbed('Invalid duration.')], ephemeral: true });
      const endsAt = Date.now() + durationMs;
      await interaction.deferReply({ ephemeral: true });
      const embed = buildEmbed(prize, winners, endsAt, interaction.user.id, 0);
      const tempRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('giveaway_enter_0').setLabel('🎉 Enter Giveaway (0)').setStyle(ButtonStyle.Success)
      );
      const msg = await interaction.channel.send({ embeds: [embed], components: [tempRow] });
      db.prepare('INSERT INTO giveaways (guild_id, channel_id, message_id, prize, winner_count, ends_at, host_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(guildId, interaction.channel.id, msg.id, prize, winners, endsAt, interaction.user.id);
      const gw = db.prepare('SELECT id FROM giveaways WHERE message_id = ?').get(msg.id);
      await msg.edit({ components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`giveaway_enter_${gw.id}`).setLabel('🎉 Enter Giveaway (0)').setStyle(ButtonStyle.Success)
      )] });
      await interaction.editReply({ embeds: [successEmbed(`Giveaway live in <#${interaction.channel.id}>! Ends <t:${Math.floor(endsAt/1000)}:R>`)] });
    }

    if (sub === 'end') {
      const messageId = interaction.options.getString('message_id');
      const gw = db.prepare('SELECT * FROM giveaways WHERE message_id = ? AND guild_id = ?').get(messageId, guildId);
      if (!gw) return interaction.reply({ embeds: [errorEmbed('Giveaway not found.')], ephemeral: true });
      if (gw.ended) return interaction.reply({ embeds: [errorEmbed('Already ended.')], ephemeral: true });
      db.prepare('UPDATE giveaways SET ended = 1, ends_at = ? WHERE id = ?').run(Date.now(), gw.id);
      const entries = db.prepare('SELECT user_id FROM giveaway_entries WHERE giveaway_id = ?').all(gw.id);
      const msg = await interaction.channel.messages.fetch(messageId).catch(() => null);
      if (!entries.length) {
        const embed = new EmbedBuilder().setColor(0xed4245).setTitle('🎉 Giveaway Ended').setDescription(`**Prize:** ${gw.prize}\n\n❌ No entries.`).setTimestamp();
        if (msg) await msg.edit({ embeds: [embed], components: [] }).catch(() => {});
        return interaction.reply({ embeds: [successEmbed('Giveaway ended — no entries.')] });
      }
      const winnerList = [...entries].sort(() => Math.random() - 0.5).slice(0, Math.min(gw.winner_count, entries.length));
      const mentions = winnerList.map(w => `<@${w.user_id}>`).join(', ');
      const embed = new EmbedBuilder().setColor(0x57f287).setTitle('🎉 Giveaway Ended!')
        .setDescription(`**Prize:** ${gw.prize}\n**Winner(s):** ${mentions}`).setFooter({ text: `${entries.length} entries` }).setTimestamp();
      if (msg) await msg.edit({ embeds: [embed], components: [] }).catch(() => {});
      await interaction.reply({ content: `🎊 ${mentions} won **${gw.prize}**!`, embeds: [embed] });
    }

    if (sub === 'reroll') {
      const messageId = interaction.options.getString('message_id');
      const gw = db.prepare('SELECT * FROM giveaways WHERE message_id = ? AND guild_id = ?').get(messageId, guildId);
      if (!gw) return interaction.reply({ embeds: [errorEmbed('Giveaway not found.')], ephemeral: true });
      if (!gw.ended) return interaction.reply({ embeds: [errorEmbed('Giveaway has not ended yet.')], ephemeral: true });
      const entries = db.prepare('SELECT user_id FROM giveaway_entries WHERE giveaway_id = ?').all(gw.id);
      if (!entries.length) return interaction.reply({ embeds: [errorEmbed('No entries to reroll.')], ephemeral: true });
      const winnerList = [...entries].sort(() => Math.random() - 0.5).slice(0, Math.min(gw.winner_count, entries.length));
      const mentions = winnerList.map(w => `<@${w.user_id}>`).join(', ');
      await interaction.reply({ content: `🔄 Rerolled! New winner(s): ${mentions} — Congratulations for **${gw.prize}**!` });
    }

    if (sub === 'delete') {
      const messageId = interaction.options.getString('message_id');
      const gw = db.prepare('SELECT * FROM giveaways WHERE message_id = ? AND guild_id = ?').get(messageId, guildId);
      if (!gw) return interaction.reply({ embeds: [errorEmbed('Giveaway not found.')], ephemeral: true });
      db.prepare('DELETE FROM giveaway_entries WHERE giveaway_id = ?').run(gw.id);
      db.prepare('DELETE FROM giveaways WHERE id = ?').run(gw.id);
      const msg = await interaction.channel.messages.fetch(messageId).catch(() => null);
      if (msg) await msg.delete().catch(() => {});
      await interaction.reply({ embeds: [successEmbed('Giveaway deleted.')], ephemeral: true });
    }
  },
};
