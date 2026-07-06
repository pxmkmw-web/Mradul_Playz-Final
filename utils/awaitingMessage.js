/**
 * In-memory store for "awaiting next message" states.
 * Key: `${guildId}:${userId}`
 * Value: { type: 'levelMessage' | 'welcomeMessage' | 'leaveMessage' }
 */
const pending = new Map();
module.exports = pending;
