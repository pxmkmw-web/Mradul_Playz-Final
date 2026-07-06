# 🤖 All-Rounder Discord Bot

A full-featured Discord bot built with **discord.js v14** and **SQLite**.
Works across **every server** it's added to — all settings, warnings, automod config,
autoresponders, and reaction roles are stored per-server automatically.

---

## ✅ Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Fill in your `.env`
Open `.env` and replace the placeholder values:

| Variable | Where to find it |
|---|---|
| `DISCORD_TOKEN` | [discord.com/developers/applications](https://discord.com/developers/applications) → Your App → Bot → Token |
| `CLIENT_ID` | Same portal → General Information → Application ID |
| `MONGODB_URI` | [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) (free tier) → Connect → Drivers → connection string. **Required for data (AFK, tickets, economy, levels, etc.) to survive redeploys or switching hosts.** Without it, data only lives on local disk and most hosts wipe that on every deploy. |

The bot's actual database engine is still fast in-memory SQLite — MongoDB is just where it's automatically backed up to (a few seconds after any change, and on shutdown) and restored from on startup. So you get instant queries locally, plus data that survives host migrations.

### 3. Enable Privileged Gateway Intents
In the Developer Portal → Your App → Bot, enable:
- ✅ **Server Members Intent**
- ✅ **Message Content Intent**

### 4. Deploy slash commands globally
```bash
npm run deploy
```
This registers all slash commands **globally** — they will appear in every server the bot
is in. Discord takes up to **1 hour** to roll out global commands to all servers.

### 5. Start the bot
```bash
npm start
```

### 6. Invite the bot to servers
Use this URL (replace `YOUR_CLIENT_ID`):
```
https://discord.com/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=8&scope=bot%20applications.commands
```
`permissions=8` is Administrator — you can reduce this to specific permissions if preferred.

---

## 📋 Commands

### Moderation
| Command | Permission needed |
|---|---|
| `/kick @user [reason]` | Kick Members |
| `/ban @user [reason] [delete_days]` | Ban Members |
| `/unban user_id` | Ban Members |
| `/timeout @user duration [reason]` | Moderate Members |
| `/untimeout @user` | Moderate Members |
| `/warn @user reason` | Moderate Members |
| `/warnings @user` | Moderate Members |
| `/clear amount [@user]` | Manage Messages |
| `/slowmode seconds` | Manage Channels |

### Auto-Moderation *(Manage Server)*
| Command | What it does |
|---|---|
| `/automod antispam on/off` | Auto-mutes users sending 5+ messages in 3s |
| `/automod antilink on/off [#whitelist]` | Deletes messages with URLs |
| `/automod antiinvite on/off` | Deletes Discord invite links |
| `/automod wordfilter on/off [add] [remove]` | Filters bad words |
| `/automod capsfilter on/off [threshold%]` | Deletes excessive caps (default 70%) |
| `/automod mentionspam on/off [limit]` | Mutes users mass-pinging (default 5) |
| `/automod raidprotection on/off` | Kicks during mass-join raids |
| `/automod status` | Shows this server's current config |

### Auto-Responder *(Manage Server)*
| Command | What it does |
|---|---|
| `/autoresponder add trigger response` | Add a keyword auto-reply |
| `/autoresponder remove trigger` | Delete an auto-reply |
| `/autoresponder edit trigger response` | Update an existing auto-reply |
| `/autoresponder list` | List all auto-replies for this server |

### Utility *(everyone)*
| Command | What it does |
|---|---|
| `/ping` | Bot latency |
| `/userinfo [@user]` | User details |
| `/serverinfo` | Server details |
| `/avatar [@user]` | Show avatar |
| `/roleinfo @role` | Role details |
| `/poll question [options]` | Create a reaction poll |
| `/remindme time reminder` | Set a reminder (e.g. `1h`, `30m`) |
| `/afk [reason]` | Set AFK — bot notifies pingers and removes on next message |

### Welcome / Roles *(Manage Server / Manage Roles)*
| Command | What it does |
|---|---|
| `/welcome #channel message` | Set welcome channel + message (`{user}`, `{server}`) |
| `/autorole @role` | Auto-assign a role to new members |
| `/reactionrole message_id emoji @role` | Bind a role to a reaction |
| `/selfrole register @role` | Make a role self-assignable |
| `/selfrole add @role` | Give yourself a self-role |
| `/selfrole remove @role` | Remove a self-role from yourself |
| `/selfrole list` | List self-assignable roles |

### Ticket System *(Manage Channels)*
| Command | What it does |
|---|---|
| `/buttonadd messageid:<id>` | Opens a form to add up to 5 ticket-opening buttons to one of the bot's own messages (fill only the ones you want — button 1 is required, 2–5 are optional) |
| `/button remove id:<message id>` | Removes all ticket buttons from a message |
| `/ticket category id:<category>` | Sets the category new ticket channels are created under |
| `/ticket categorydelete id:<category>` | Clears the configured ticket category (must match the current one) |
| `/ticketaccessroles role1:<role> role2..role10:<role>` | Sets which roles (up to 10) get access to every ticket, in addition to the ticket creator |
| `/ticket add member:<user>` | Adds a member to the ticket channel you're in |
| `/ticket remove member:<user>` | Removes a member from the ticket channel you're in |
| `/ticket claim` | Claims the ticket you're currently in |
| `/ticket close [reason]` | Immediately closes the current ticket (deletes the channel after a short notice) |
| `/ticket closerequest [reason]` | Asks the ticket creator to confirm closing — they get Confirm/Keep Open buttons |

**How it works:** Clicking a ticket button creates a private channel under the configured category, named `<button-name>-<username>` (e.g. a "Nitro ID 1 Month" button clicked by `mradul` creates `nitroid1month-mradul`). The ticket creator and all configured access roles are pinged and given access; everyone else is denied. `/ticket add`/`remove`, `claim`, `close`, and `closerequest` only work when run inside an active ticket channel, and are restricted to users with an access role or the Manage Channels permission.

### Config *(Manage Server)*
| Command | What it does |
|---|---|
| `/setlog #channel` | Channel for general logs |
| `/setmodlog #channel` | Channel for moderation logs |
| `/setwelcome #channel message` | Set welcome channel |

---

## 🧠 AFK System
- `/afk [reason]` sets your AFK status
- Someone **pings** an AFK user → their message is **deleted**, bot sends a 8s notice
- **AFK user sends a message** → bot sends "Welcome back! I removed your AFK" (5s then deletes)

---

## 📁 Project Structure
```
index.js              ← bot entry point
deploy-commands.js    ← register slash commands globally
.env                  ← your secrets (never commit this)
bot.sqlite            ← auto-created database (add to .gitignore!)
commands/
  moderation/         ← kick ban unban timeout untimeout warn warnings clear slowmode
  automod/            ← /automod (all subcommands)
  autoresponder/      ← /autoresponder (all subcommands)
  utility/            ← ping userinfo serverinfo avatar roleinfo poll remindme afk
  roles/              ← welcome autorole reactionrole selfrole
  config/             ← setlog setmodlog setwelcome
events/
  ready.js            ← startup + reminder poller
  interactionCreate.js← slash command handler
  messageCreate.js    ← automod + autoresponder + AFK
  guildMemberAdd.js   ← welcome + autorole + raid protection
  reactionRoles.js    ← reaction role grant/remove
database/
  db.js               ← SQLite schema + helpers
utils/
  loadCommands.js     ← dynamic command loader
  loadEvents.js       ← dynamic event loader
  permissions.js      ← permission checks + embed helpers
```

## ⚠️ Important Notes
- Add `bot.sqlite` to your `.gitignore` — it contains all server data
- Never share your `.env` / bot token
- If you want to host this 24/7, use a VPS (e.g. DigitalOcean, Railway, Fly.io) or a bot hosting service
