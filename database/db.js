const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');
const { MongoClient, ServerApiVersion } = require('mongodb');

const DB_PATH = path.join(__dirname, '..', 'bot.sqlite');
let _db = null;

// ── MongoDB backing store ──────────────────────────────────────────
// The bot keeps using its fast in-memory SQLite engine for every query
// (zero changes needed anywhere else in the codebase). MongoDB is used
// purely as a durable backup of that database, so data survives host
// switches / redeploys / dyno restarts that wipe local disk.
let _mongoClient = null;
let _mongoCollection = null;
let _pushTimer = null;
const MONGO_DOC_ID = 'sqlite_backup';

async function connectMongo() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.warn('⚠️  MONGODB_URI not set — running with local file storage only. Data will NOT survive a host change.');
    return;
  }
  try {
    _mongoClient = new MongoClient(uri, {
      serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true },
    });
    await _mongoClient.connect();
    const dbName = process.env.MONGODB_DB || 'discordbot';
    _mongoCollection = _mongoClient.db(dbName).collection('bot_backups');
    console.log('✅ Connected to MongoDB — data will persist across host changes.');
  } catch (err) {
    console.error('❌ Could not connect to MongoDB, falling back to local file storage only:', err.message);
    _mongoClient = null;
    _mongoCollection = null;
  }
}

/** Pulls the latest SQLite backup out of MongoDB, if one exists. */
async function loadFromMongo() {
  if (!_mongoCollection) return null;
  try {
    const doc = await _mongoCollection.findOne({ _id: MONGO_DOC_ID });
    if (doc?.data?.buffer) return Buffer.from(doc.data.buffer);
    if (doc?.data) return Buffer.from(doc.data);
    return null;
  } catch (err) {
    console.error('❌ Failed to load database from MongoDB:', err.message);
    return null;
  }
}

/** Pushes the current in-memory SQLite database up to MongoDB. */
async function pushToMongo() {
  if (!_mongoCollection || !_db) return;
  try {
    const buffer = Buffer.from(_db.export());
    await _mongoCollection.updateOne(
      { _id: MONGO_DOC_ID },
      { $set: { data: buffer, updatedAt: new Date() } },
      { upsert: true }
    );
  } catch (err) {
    console.error('❌ Failed to back up database to MongoDB:', err.message);
  }
}

function save() {
  // Instant local write — cheap safety net + lets the bot keep working if Mongo hiccups.
  fs.writeFileSync(DB_PATH, Buffer.from(_db.export()));
  // Debounced push to MongoDB so hot paths (XP gain, economy, etc.) don't hammer the network.
  clearTimeout(_pushTimer);
  _pushTimer = setTimeout(pushToMongo, 3000);
}

/** Flushes any pending write immediately — used on shutdown so nothing is lost. */
async function flushNow() {
  clearTimeout(_pushTimer);
  await pushToMongo();
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    console.log(`\n💾 ${sig} received — saving database to MongoDB before exit...`);
    await flushNow();
    process.exit(0);
  });
}

function toArr(args) {
  if (!args || args.length === 0) return [];
  if (args.length === 1 && Array.isArray(args[0])) return args[0];
  return Array.from(args);
}

function makeStmt(sql) {
  return {
    run(...args) {
      const params = toArr(args);
      _db.run(sql, params.length ? params : undefined);
      const changes = _db.getRowsModified();
      save();
      return { changes };
    },
    get(...args) {
      const params = toArr(args);
      const stmt = _db.prepare(sql);
      stmt.bind(params.length ? params : []);
      const row = stmt.step() ? stmt.getAsObject() : undefined;
      stmt.free();
      return row;
    },
    all(...args) {
      const params = toArr(args);
      const stmt = _db.prepare(sql);
      stmt.bind(params.length ? params : []);
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      stmt.free();
      return rows;
    },
  };
}

const db = {
  prepare(sql) { return makeStmt(sql); },
  exec(sql) { _db.exec(sql); save(); },
  pragma() {},
};

// Full schema — all tables and columns
const SCHEMA = `
CREATE TABLE IF NOT EXISTS warnings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  moderator_id TEXT NOT NULL, reason TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS guild_config (
  guild_id TEXT PRIMARY KEY, log_channel TEXT, modlog_channel TEXT,
  welcome_channel TEXT, welcome_message TEXT,
  leave_channel TEXT, leave_message TEXT,
  autorole_id TEXT, currency_name TEXT DEFAULT 'coins', bypass_role_id TEXT
);
CREATE TABLE IF NOT EXISTS automod_config (
  guild_id TEXT PRIMARY KEY, antispam INTEGER DEFAULT 0,
  antilink INTEGER DEFAULT 0, antiinvite INTEGER DEFAULT 0,
  wordfilter INTEGER DEFAULT 0, capsfilter INTEGER DEFAULT 0,
  caps_threshold INTEGER DEFAULT 70, mentionspam INTEGER DEFAULT 0,
  mention_limit INTEGER DEFAULT 5, raidprotection INTEGER DEFAULT 0,
  link_whitelist_channel TEXT
);
CREATE TABLE IF NOT EXISTS word_filter_list (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, word TEXT NOT NULL, UNIQUE(guild_id, word)
);
CREATE TABLE IF NOT EXISTS autoresponders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, trigger TEXT NOT NULL, response TEXT NOT NULL,
  UNIQUE(guild_id, trigger)
);
CREATE TABLE IF NOT EXISTS reaction_roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, message_id TEXT NOT NULL,
  emoji TEXT NOT NULL, role_id TEXT NOT NULL, UNIQUE(message_id, emoji)
);
CREATE TABLE IF NOT EXISTS self_roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, role_id TEXT NOT NULL, UNIQUE(guild_id, role_id)
);
CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL, channel_id TEXT NOT NULL,
  reminder TEXT NOT NULL, remind_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS afk (
  user_id TEXT, guild_id TEXT NOT NULL, reason TEXT,
  set_at INTEGER NOT NULL, PRIMARY KEY (user_id, guild_id)
);
CREATE TABLE IF NOT EXISTS giveaways (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, message_id TEXT,
  prize TEXT NOT NULL, winner_count INTEGER DEFAULT 1,
  ends_at INTEGER NOT NULL, ended INTEGER DEFAULT 0, host_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS giveaway_entries (
  giveaway_id INTEGER NOT NULL, user_id TEXT NOT NULL,
  PRIMARY KEY (giveaway_id, user_id)
);
CREATE TABLE IF NOT EXISTS levels (
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  xp INTEGER DEFAULT 0, level INTEGER DEFAULT 0,
  PRIMARY KEY (guild_id, user_id)
);
CREATE TABLE IF NOT EXISTS level_config (
  guild_id TEXT PRIMARY KEY, enabled INTEGER DEFAULT 1,
  channel_id TEXT, level_message TEXT
);
CREATE TABLE IF NOT EXISTS vc_sessions (
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  joined_at INTEGER NOT NULL, PRIMARY KEY (guild_id, user_id)
);
CREATE TABLE IF NOT EXISTS economy (
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  wallet INTEGER DEFAULT 0, bank INTEGER DEFAULT 0,
  PRIMARY KEY (guild_id, user_id)
);
CREATE TABLE IF NOT EXISTS economy_cooldowns (
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  type TEXT NOT NULL, expires_at INTEGER NOT NULL,
  PRIMARY KEY (guild_id, user_id, type)
);
CREATE TABLE IF NOT EXISTS saved_embeds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, name TEXT NOT NULL,
  title TEXT, description TEXT, author TEXT,
  footer TEXT, has_timestamp INTEGER DEFAULT 0,
  color TEXT DEFAULT '5865f2',
  UNIQUE(guild_id, name)
);
CREATE TABLE IF NOT EXISTS ticket_config (
  guild_id TEXT PRIMARY KEY,
  category_id TEXT,
  access_roles TEXT DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS ticket_buttons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, message_id TEXT NOT NULL,
  channel_id TEXT NOT NULL, custom_id TEXT UNIQUE,
  label TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, channel_id TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL, button_label TEXT,
  claimed_by TEXT, status TEXT DEFAULT 'open',
  created_at INTEGER NOT NULL, close_request_reason TEXT
);
CREATE TABLE IF NOT EXISTS ignored_channels (
  guild_id TEXT NOT NULL, channel_id TEXT NOT NULL,
  PRIMARY KEY (guild_id, channel_id)
);
CREATE TABLE IF NOT EXISTS ticket_panels (
  guild_id TEXT NOT NULL, name TEXT NOT NULL,
  message_before TEXT, title TEXT, description TEXT,
  thumbnail_url TEXT, footer TEXT, color TEXT DEFAULT '5865f2',
  channel_id TEXT, message_id TEXT,
  PRIMARY KEY (guild_id, name)
);
CREATE TABLE IF NOT EXISTS panel_buttons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, panel_name TEXT NOT NULL,
  position INTEGER NOT NULL, label TEXT NOT NULL,
  emoji TEXT, style TEXT DEFAULT 'Primary'
);
CREATE TABLE IF NOT EXISTS work_sessions (
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  job TEXT NOT NULL, needed INTEGER NOT NULL, done INTEGER DEFAULT 0,
  pay_min INTEGER NOT NULL, pay_max INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  PRIMARY KEY (guild_id, user_id)
);
CREATE TABLE IF NOT EXISTS counting_config (
  guild_id TEXT PRIMARY KEY, channel_id TEXT,
  current_count INTEGER DEFAULT 0, last_user_id TEXT,
  active INTEGER DEFAULT 0, high_score INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS invite_config (
  guild_id TEXT PRIMARY KEY, channel_id TEXT,
  enabled INTEGER DEFAULT 0, message TEXT
);
CREATE TABLE IF NOT EXISTS invites (
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  invites INTEGER DEFAULT 0, PRIMARY KEY (guild_id, user_id)
);
CREATE TABLE IF NOT EXISTS autoroles (
  guild_id TEXT NOT NULL, role_id TEXT NOT NULL,
  PRIMARY KEY (guild_id, role_id)
);
CREATE TABLE IF NOT EXISTS bot_autoroles (
  guild_id TEXT NOT NULL, role_id TEXT NOT NULL,
  PRIMARY KEY (guild_id, role_id)
);
CREATE TABLE IF NOT EXISTS temp_roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  role_id TEXT NOT NULL, expires_at INTEGER NOT NULL
);
`;

// Migration — safely add new columns to existing databases
const MIGRATIONS = [
  `ALTER TABLE guild_config ADD COLUMN leave_channel TEXT`,
  `ALTER TABLE guild_config ADD COLUMN leave_message TEXT`,
  `ALTER TABLE guild_config ADD COLUMN bypass_role_id TEXT`,
  `ALTER TABLE guild_config ADD COLUMN currency_name TEXT DEFAULT 'coins'`,
  `ALTER TABLE guild_config ADD COLUMN prefix TEXT DEFAULT '!'`,
  `ALTER TABLE guild_config ADD COLUMN announce_channel TEXT`,
  `ALTER TABLE guild_config ADD COLUMN currency_emoji TEXT DEFAULT '🪙'`,
  `ALTER TABLE guild_config ADD COLUMN welcome_title TEXT`,
  `ALTER TABLE guild_config ADD COLUMN welcome_thumbnail TEXT`,
  `ALTER TABLE guild_config ADD COLUMN welcome_footer TEXT`,
  `ALTER TABLE guild_config ADD COLUMN welcome_before TEXT`,
  `ALTER TABLE guild_config ADD COLUMN leave_title TEXT`,
  `ALTER TABLE guild_config ADD COLUMN leave_thumbnail TEXT`,
  `ALTER TABLE guild_config ADD COLUMN leave_footer TEXT`,
  `ALTER TABLE guild_config ADD COLUMN leave_before TEXT`,
  `ALTER TABLE level_config ADD COLUMN level_message TEXT`,
  `ALTER TABLE level_config ADD COLUMN level_title TEXT`,
  `ALTER TABLE level_config ADD COLUMN level_thumbnail TEXT`,
  `ALTER TABLE level_config ADD COLUMN level_footer TEXT`,
  `ALTER TABLE level_config ADD COLUMN level_before TEXT`,
];

function getGuildConfig(guildId) {
  let row = db.prepare('SELECT * FROM guild_config WHERE guild_id = ?').get(guildId);
  if (!row) {
    db.prepare('INSERT OR IGNORE INTO guild_config (guild_id) VALUES (?)').run(guildId);
    row = db.prepare('SELECT * FROM guild_config WHERE guild_id = ?').get(guildId);
  }
  return row;
}

function getAutomodConfig(guildId) {
  let row = db.prepare('SELECT * FROM automod_config WHERE guild_id = ?').get(guildId);
  if (!row) {
    db.prepare('INSERT OR IGNORE INTO automod_config (guild_id) VALUES (?)').run(guildId);
    row = db.prepare('SELECT * FROM automod_config WHERE guild_id = ?').get(guildId);
  }
  return row;
}

function getEconomy(guildId, userId) {
  let row = db.prepare('SELECT * FROM economy WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
  if (!row) {
    db.prepare('INSERT OR IGNORE INTO economy (guild_id, user_id) VALUES (?, ?)').run(guildId, userId);
    row = db.prepare('SELECT * FROM economy WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
  }
  return row;
}

function getTicketConfig(guildId) {
  let row = db.prepare('SELECT * FROM ticket_config WHERE guild_id = ?').get(guildId);
  if (!row) {
    db.prepare('INSERT OR IGNORE INTO ticket_config (guild_id) VALUES (?)').run(guildId);
    row = db.prepare('SELECT * FROM ticket_config WHERE guild_id = ?').get(guildId);
  }
  return row;
}

function getLevelConfig(guildId) {
  let row = db.prepare('SELECT * FROM level_config WHERE guild_id = ?').get(guildId);
  if (!row) {
    db.prepare('INSERT OR IGNORE INTO level_config (guild_id) VALUES (?)').run(guildId);
    row = db.prepare('SELECT * FROM level_config WHERE guild_id = ?').get(guildId);
  }
  return row;
}

// XP needed (cumulative) to reach level n: 30 * (2^n - 1)
function xpForLevel(n) { return 30 * (Math.pow(2, n) - 1); }

async function initDatabase() {
  await connectMongo();

  const SQL = await initSqlJs();
  const mongoBuffer = await loadFromMongo();

  if (mongoBuffer) {
    console.log('📦 Restoring database from MongoDB backup...');
    _db = new SQL.Database(mongoBuffer);
  } else if (fs.existsSync(DB_PATH)) {
    console.log('📦 No MongoDB backup found — restoring from local file.');
    _db = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    _db = new SQL.Database();
  }

  _db.exec(SCHEMA);

  // Run migrations safely — ignore errors if column already exists
  for (const migration of MIGRATIONS) {
    try { _db.exec(migration); } catch (_) {}
  }

  save();
  await flushNow(); // make sure a brand-new / migrated DB is backed up to Mongo immediately
  console.log('✅ Database ready.');
}

module.exports = { db, initDatabase, getGuildConfig, getAutomodConfig, getEconomy, getLevelConfig, getTicketConfig, xpForLevel };
