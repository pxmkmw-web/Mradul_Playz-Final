const { SlashCommandBuilder } = require('discord.js');
const { db, getGuildConfig } = require('../../database/db');

const COOLDOWN_MS = 24 * 60 * 60 * 1000;
const JOBS = [
  { name: 'Engineer', min: 250, max: 450 },
  { name: 'Doctor', min: 300, max: 550 },
  { name: 'Architect', min: 250, max: 450 },
  { name: 'Police Officer', min: 180, max: 350 },
  { name: 'Teacher', min: 120, max: 280 },
  { name: 'Chef', min: 130, max: 300 },
  { name: 'Firefighter', min: 180, max: 350 },
  { name: 'Lawyer', min: 300, max: 600 },
  { name: 'Pilot', min: 350, max: 600 },
  { name: 'Mechanic', min: 150, max: 320 },
];

module.exports = {
  data: new SlashCommandBuilder().setName('work').setDescription('Clock in for a shift and earn coins by chatting'),
  async execute(interaction) {
    const guildId = interaction.guild.id;
    const userId = interaction.user.id;

    const session = db.prepare('SELECT * FROM work_sessions WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
    if (session) {
      const left = session.needed - session.done;
      return interaction.reply(
        `You're already clocked in as a **${session.job}** — ${left} more message${left === 1 ? '' : 's'} in any channel and you'll get paid automatically.`
      );
    }

    const cd = db.prepare("SELECT expires_at FROM economy_cooldowns WHERE guild_id = ? AND user_id = ? AND type = 'work'").get(guildId, userId);
    if (cd && Date.now() < cd.expires_at) {
      const hoursLeft = Math.ceil((cd.expires_at - Date.now()) / 3600000);
      return interaction.reply(`You're still recovering from your last shift. Come back in about ${hoursLeft}h to work again.`);
    }

    const job = JOBS[Math.floor(Math.random() * JOBS.length)];
    const needed = Math.floor(Math.random() * 4) + 5; // 5-8 messages
    db.prepare('INSERT INTO work_sessions (guild_id, user_id, job, needed, done, pay_min, pay_max, started_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?)')
      .run(guildId, userId, job.name, needed, job.min, job.max, Date.now());

    return interaction.reply(
      `You got hired as a **${job.name}** for today. Send ${needed} messages in any channel here to finish the shift — I'll pay you out and let you know the second you're done.`
    );
  },
};
