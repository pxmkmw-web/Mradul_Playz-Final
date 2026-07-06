// Lets any existing slash command also run as a prefix text command (e.g. "!ping"),
// without needing to rewrite every command file individually.
//
// It builds a fake "interaction" object from a Message, positionally mapping the
// words typed after the command name onto that command's declared options (in the
// order they're defined in the SlashCommandBuilder). Things that genuinely require
// a real Discord interaction — modals, autocomplete — politely bail with a note to
// use the slash command instead.

const OPTION_TYPES = {
  SUB_COMMAND: 1,
  SUB_COMMAND_GROUP: 2,
  STRING: 3,
  INTEGER: 4,
  BOOLEAN: 5,
  USER: 6,
  CHANNEL: 7,
  ROLE: 8,
  MENTIONABLE: 9,
  NUMBER: 10,
};

class LegacyUsageError extends Error {}

async function resolveValue(type, raw, message) {
  if (raw === undefined) return null;
  switch (type) {
    case OPTION_TYPES.STRING:
      return raw;
    case OPTION_TYPES.INTEGER: {
      const n = parseInt(raw, 10);
      return Number.isNaN(n) ? null : n;
    }
    case OPTION_TYPES.NUMBER: {
      const n = parseFloat(raw);
      return Number.isNaN(n) ? null : n;
    }
    case OPTION_TYPES.BOOLEAN:
      return ['true', 'yes', 'on', '1'].includes(raw.toLowerCase());
    case OPTION_TYPES.USER: {
      const id = raw.replace(/[<@!>]/g, '');
      return message.client.users.fetch(id).catch(() => null);
    }
    case OPTION_TYPES.CHANNEL: {
      const id = raw.replace(/[<#>]/g, '');
      return message.guild.channels.cache.get(id) || null;
    }
    case OPTION_TYPES.ROLE: {
      const id = raw.replace(/[<@&>]/g, '');
      return message.guild.roles.cache.get(id) || null;
    }
    case OPTION_TYPES.MENTIONABLE: {
      const id = raw.replace(/[<@!&>]/g, '');
      return message.guild.roles.cache.get(id) || (await message.client.users.fetch(id).catch(() => null));
    }
    default:
      return raw;
  }
}

/** Builds a fake interaction-like object from a text message so slash command handlers can run unmodified. */
async function buildShimInteraction(message, commandData, args) {
  const topLevelOptions = commandData.options || [];
  const hasSubcommands = topLevelOptions.length > 0 && topLevelOptions[0].type === OPTION_TYPES.SUB_COMMAND;

  let subcommandName = null;
  let effectiveSchema = topLevelOptions;
  let tokens = args;

  if (hasSubcommands) {
    subcommandName = (args[0] || '').toLowerCase();
    tokens = args.slice(1);
    const subDef = topLevelOptions.find((o) => o.name === subcommandName);
    if (!subDef) {
      throw new LegacyUsageError(`Missing/unknown subcommand. Options: ${topLevelOptions.map((o) => o.name).join(', ')}`);
    }
    effectiveSchema = subDef.options || [];
  }

  const rawValues = {};
  let idx = 0;
  for (let i = 0; i < effectiveSchema.length; i++) {
    const opt = effectiveSchema[i];
    const isLast = i === effectiveSchema.length - 1;
    if (idx >= tokens.length) {
      if (opt.required) throw new LegacyUsageError(`Missing required argument: \`${opt.name}\``);
      continue;
    }
    if (opt.type === OPTION_TYPES.STRING && isLast) {
      rawValues[opt.name] = tokens.slice(idx).join(' ');
      idx = tokens.length;
    } else {
      rawValues[opt.name] = tokens[idx];
      idx++;
    }
  }

  const resolved = {};
  for (const opt of effectiveSchema) {
    resolved[opt.name] = await resolveValue(opt.type, rawValues[opt.name], message);
  }

  let sentMessage = null;

  const interaction = {
    isChatInputCommand: () => true,
    isButton: () => false,
    isModalSubmit: () => false,
    commandName: commandData.name,
    client: message.client,
    guild: message.guild,
    guildId: message.guild.id,
    channel: message.channel,
    member: message.member,
    user: message.author,
    replied: false,
    deferred: false,
    options: {
      getSubcommand: () => subcommandName,
      getString: (name) => resolved[name] ?? null,
      getInteger: (name) => resolved[name] ?? null,
      getNumber: (name) => resolved[name] ?? null,
      getBoolean: (name) => resolved[name] ?? null,
      getUser: (name) => resolved[name] ?? null,
      getChannel: (name) => resolved[name] ?? null,
      getRole: (name) => resolved[name] ?? null,
      getMentionable: (name) => resolved[name] ?? null,
      getAttachment: () => null,
    },
    async reply(payload) {
      if (typeof payload === 'string') payload = { content: payload };
      const { ephemeral, ...rest } = payload;
      const sent = await message.reply({ ...rest, allowedMentions: rest.allowedMentions || { repliedUser: false } });
      sentMessage = sent;
      interaction.replied = true;
      return sent;
    },
    async deferReply() {
      interaction.deferred = true;
      return null;
    },
    async editReply(payload) {
      if (typeof payload === 'string') payload = { content: payload };
      const { ephemeral, ...rest } = payload;
      if (sentMessage) return sentMessage.edit(rest).catch(() => {});
      sentMessage = await message.channel.send(rest);
      return sentMessage;
    },
    async followUp(payload) {
      if (typeof payload === 'string') payload = { content: payload };
      const { ephemeral, ...rest } = payload;
      return message.channel.send(rest);
    },
    async deleteReply() {
      if (sentMessage) return sentMessage.delete().catch(() => {});
    },
    showModal() {
      return message.reply({
        content: `⚙️ That command uses an interactive form and only works as a slash command — try \`/${commandData.name}\`.`,
        allowedMentions: { repliedUser: false },
      });
    },
  };

  return interaction;
}

module.exports = { buildShimInteraction, LegacyUsageError, OPTION_TYPES };
