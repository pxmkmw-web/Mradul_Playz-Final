const { EmbedBuilder } = require('discord.js');
const { getGuildConfig } = require('../database/db');

async function sendLog(client, guildId, embed) {
  const cfg = getGuildConfig(guildId);
  if (!cfg?.log_channel) return;
  const ch = client.channels.cache.get(cfg.log_channel);
  if (ch) await ch.send({ embeds: [embed] }).catch(() => {});
}

async function sendModLog(client, guildId, embed) {
  const cfg = getGuildConfig(guildId);
  if (!cfg?.modlog_channel) return;
  const ch = client.channels.cache.get(cfg.modlog_channel);
  if (ch) await ch.send({ embeds: [embed] }).catch(() => {});
}

module.exports = { sendLog, sendModLog };
