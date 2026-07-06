const { PermissionFlagsBits, ChannelType, EmbedBuilder } = require('discord.js');
const { db, getTicketConfig } = require('../database/db');
const { errorEmbed } = require('./permissions');

/** Turns "Nitro ID 1 month" into "nitroid1month" (lowercase, alphanumeric only). */
function sanitizePart(str) {
  const clean = String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
  return clean || 'user';
}

function getAccessRoleIds(cfg) {
  try {
    const parsed = JSON.parse(cfg?.access_roles || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** True if the member holds a ticket access role or has ManageChannels. */
function isTicketStaff(member, cfg) {
  if (member.permissions.has(PermissionFlagsBits.ManageChannels)) return true;
  const accessRoles = getAccessRoleIds(cfg);
  return accessRoles.some((rid) => member.roles.cache.has(rid));
}

function getTicketByChannel(channelId) {
  return db.prepare('SELECT * FROM tickets WHERE channel_id = ?').get(channelId);
}

function buildOverwrites(guild, ownerId, accessRoleIds) {
  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: ownerId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
    {
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels,
      ],
    },
  ];
  for (const roleId of accessRoleIds) {
    overwrites.push({
      id: roleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    });
  }
  return overwrites;
}

/**
 * Creates a ticket channel for the given button label and the user who clicked it.
 * `interaction` must already be deferred (ephemeral) by the caller.
 */
async function createTicket(interaction, label) {
  const guild = interaction.guild;
  const cfg = getTicketConfig(guild.id);

  if (!cfg.category_id) {
    return interaction.editReply({ embeds: [errorEmbed('Tickets are not set up yet — an admin needs to run `/ticket category` first.')] });
  }

  const category = guild.channels.cache.get(cfg.category_id);
  if (!category || category.type !== ChannelType.GuildCategory) {
    return interaction.editReply({ embeds: [errorEmbed('The configured ticket category no longer exists. Ask an admin to set it again with `/ticket category`.')] });
  }

  const existing = db
    .prepare("SELECT * FROM tickets WHERE guild_id = ? AND owner_id = ? AND status = 'open'")
    .get(guild.id, interaction.user.id);
  if (existing) {
    return interaction.editReply({ embeds: [errorEmbed(`You already have an open ticket: <#${existing.channel_id}>`)] });
  }

  const accessRoleIds = getAccessRoleIds(cfg).filter((rid) => guild.roles.cache.has(rid));
  const channelName = `${sanitizePart(label)}-${sanitizePart(interaction.user.username)}`;

  const channel = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: category.id,
    permissionOverwrites: buildOverwrites(guild, interaction.user.id, accessRoleIds),
    topic: `Ticket for ${interaction.user.tag} | ${label}`,
  });

  db.prepare(
    'INSERT INTO tickets (guild_id, channel_id, owner_id, button_label, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(guild.id, channel.id, interaction.user.id, label, 'open', Date.now());

  const pingRoles = accessRoleIds.map((rid) => `<@&${rid}>`).join(' ');
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('🎫 New Ticket')
    .setDescription(
      `Hey ${interaction.user}, thanks for reaching out!\n\n` +
        `**Reason:** ${label}\n\n` +
        `Support will be with you shortly. Use \`/ticket claim\` to claim this ticket, and \`/ticket close\` when it's resolved.`
    )
    .setFooter({ text: `Opened by ${interaction.user.tag}` })
    .setTimestamp();

  await channel.send({
    content: `${interaction.user} ${pingRoles}`.trim(),
    embeds: [embed],
  });

  return interaction.editReply({ embeds: [new EmbedBuilder().setColor(0x57f287).setDescription(`✅ Your ticket has been created: ${channel}`)] });
}

/** Sends a closing notice in the given channel and deletes it after a short delay. */
async function closeTicketChannel(channel, ticket, reason, closedBy) {
  db.prepare("UPDATE tickets SET status = 'closed' WHERE id = ?").run(ticket.id);

  const embed = new EmbedBuilder()
    .setColor(0xed4245)
    .setTitle('🔒 Ticket Closing')
    .setDescription(`This ticket is being closed by ${closedBy}.\n\n**Reason:** ${reason}\n\nThis channel will be deleted in 5 seconds.`)
    .setTimestamp();

  await channel.send({ embeds: [embed] }).catch(() => {});

  setTimeout(() => {
    channel.delete(`Ticket closed by ${closedBy.tag || closedBy.id}: ${reason}`).catch(() => {});
  }, 5000);
}

module.exports = {
  sanitizePart,
  getAccessRoleIds,
  isTicketStaff,
  getTicketByChannel,
  buildOverwrites,
  createTicket,
  closeTicketChannel,
};
