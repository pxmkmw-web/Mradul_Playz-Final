/**
 * For the bot's own status/confirmation replies (config toggles, "channel ignored",
 * AFK set, automod warnings, counting mistakes, etc.) — auto-deletes after a few
 * seconds so channels don't fill up with bot noise.
 *
 * Do NOT use this for intentional content the user is posting on purpose:
 * /embed send, welcome/leave/level-up announcements, ticket panels, economy results, etc.
 */
async function autoDeleteReply(interaction, payload, ms = 8000) {
  await interaction.reply(payload);
  setTimeout(() => interaction.deleteReply().catch(() => {}), ms);
}

async function autoDeleteSend(channel, payload, ms = 8000) {
  const sent = await channel.send(payload).catch(() => null);
  if (sent) setTimeout(() => sent.delete().catch(() => {}), ms);
  return sent;
}

module.exports = { autoDeleteReply, autoDeleteSend };
