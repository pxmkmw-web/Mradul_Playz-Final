const { Events } = require('discord.js');
const { db } = require('../database/db');

async function handleReaction(reaction, user, add) {
  if (user.bot) return;
  if (reaction.partial) {
    try { await reaction.fetch(); } catch { return; }
  }

  const emoji = reaction.emoji.id
    ? `<${reaction.emoji.animated ? 'a' : ''}:${reaction.emoji.name}:${reaction.emoji.id}>`
    : reaction.emoji.name;

  const row = db
    .prepare('SELECT role_id, guild_id FROM reaction_roles WHERE message_id = ? AND emoji = ?')
    .get(reaction.message.id, emoji);

  if (!row) return;

  const guild = reaction.client.guilds.cache.get(row.guild_id);
  if (!guild) return;

  const member = await guild.members.fetch(user.id).catch(() => null);
  if (!member) return;

  const role = guild.roles.cache.get(row.role_id);
  if (!role) return;

  if (add) {
    await member.roles.add(role).catch(() => {});
  } else {
    await member.roles.remove(role).catch(() => {});
  }
}

module.exports = [
  {
    name: Events.MessageReactionAdd,
    async execute(reaction, user) {
      await handleReaction(reaction, user, true);
    },
  },
  {
    name: Events.MessageReactionRemove,
    async execute(reaction, user) {
      await handleReaction(reaction, user, false);
    },
  },
];
