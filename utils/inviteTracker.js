// Discord doesn't tell you which invite a new member used — you have to snapshot
// every invite's use-count beforehand and diff against it right after someone joins.
const cache = new Map(); // guildId -> Map(code -> uses)

async function cacheGuildInvites(guild) {
  try {
    const invites = await guild.invites.fetch();
    const map = new Map();
    invites.forEach((inv) => map.set(inv.code, inv.uses || 0));
    cache.set(guild.id, map);
  } catch (_) {
    // Missing Manage Server permission, or some other fetch failure — skip silently.
  }
}

/** Returns the User who owns the invite that was just used to join, or null if it can't be determined. */
async function resolveInviter(guild) {
  const before = cache.get(guild.id) || new Map();
  let inviter = null;
  try {
    const after = await guild.invites.fetch();
    for (const inv of after.values()) {
      const prevUses = before.get(inv.code) || 0;
      if ((inv.uses || 0) > prevUses) {
        inviter = inv.inviter;
        break;
      }
    }
    const map = new Map();
    after.forEach((inv) => map.set(inv.code, inv.uses || 0));
    cache.set(guild.id, map);
  } catch (_) {
    // Fetch failed (permissions, rate limit) — treat as unresolved.
  }
  return inviter;
}

module.exports = { cacheGuildInvites, resolveInviter };
