const { EmbedBuilder } = require('discord.js');

/**
 * Checks that the bot itself has the permissions it needs to carry out an action,
 * and that its role is high enough to act on the target member (if provided).
 * Returns null if OK, or a string error message if not.
 */
function checkBotPermissions(interaction, requiredPerms, targetMember = null) {
  const botMember = interaction.guild.members.me;

  const missing = requiredPerms.filter((p) => !botMember.permissions.has(p));
  if (missing.length > 0) {
    return `I'm missing the following permission(s) to do that: \`${missing.join(', ')}\``;
  }

  if (targetMember) {
    if (!targetMember.moderatable && requiredPerms.some((p) => ['BanMembers', 'KickMembers', 'ModerateMembers'].includes(p))) {
      return `I can't take action on that member — their role may be higher than or equal to mine.`;
    }
    if (botMember.roles.highest.position <= targetMember.roles.highest.position) {
      return `I can't take action on that member — their highest role is above or equal to mine.`;
    }
  }

  return null;
}

/**
 * Prevents a moderator from acting on someone with an equal/higher role than them
 * (Discord's permission checks alone don't stop a mod from targeting another mod
 * with the same permission level).
 */
function checkRoleHierarchy(interaction, targetMember) {
  if (interaction.user.id === interaction.guild.ownerId) return null; // owner bypasses
  const authorMember = interaction.member;
  if (targetMember.id === interaction.user.id) {
    return `You can't use this on yourself.`;
  }
  if (authorMember.roles.highest.position <= targetMember.roles.highest.position) {
    return `You can't take action on someone with an equal or higher role than you.`;
  }
  return null;
}

function errorEmbed(message) {
  return new EmbedBuilder().setColor(0xed4245).setDescription(`❌ ${message}`);
}

function successEmbed(message) {
  return new EmbedBuilder().setColor(0x57f287).setDescription(`✅ ${message}`);
}

module.exports = { checkBotPermissions, checkRoleHierarchy, errorEmbed, successEmbed };
