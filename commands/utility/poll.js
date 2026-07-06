const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Create a poll')
    .addStringOption((opt) => opt.setName('question').setDescription('The poll question').setRequired(true))
    .addStringOption((opt) =>
      opt
        .setName('options')
        .setDescription('Comma-separated options (2-10). Leave blank for a simple yes/no poll.')
        .setRequired(false)
    ),

  async execute(interaction) {
    const question = interaction.options.getString('question');
    const optionsRaw = interaction.options.getString('options');

    let description;
    let reactions;

    if (optionsRaw) {
      const options = optionsRaw.split(',').map((o) => o.trim()).filter(Boolean);
      if (options.length < 2 || options.length > 10) {
        return interaction.reply({ content: 'Please provide between 2 and 10 options for the poll.', ephemeral: true });
      }
      description = options.map((opt, i) => `${NUMBER_EMOJIS[i]} ${opt}`).join('\n');
      reactions = NUMBER_EMOJIS.slice(0, options.length);
    } else {
      description = '👍 Yes\n👎 No';
      reactions = ['👍', '👎'];
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(question)
      .setDescription(description)
      .setFooter({ text: `Poll by ${interaction.user.tag}` });

    await interaction.reply({ embeds: [embed] });
    const message = await interaction.fetchReply();
    for (const emoji of reactions) {
      await message.react(emoji);
    }
  },
};
