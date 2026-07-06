const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { checkBotPermissions, errorEmbed, successEmbed } = require('../../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Bulk delete messages from this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((opt) =>
      opt.setName('amount').setDescription('Number of messages to delete (1-100)').setMinValue(1).setMaxValue(100).setRequired(true)
    )
    .addUserOption((opt) => opt.setName('user').setDescription('Only delete messages from this user').setRequired(false)),

  async execute(interaction) {
    const amount = interaction.options.getInteger('amount');
    const user = interaction.options.getUser('user');

    const botError = checkBotPermissions(interaction, ['ManageMessages']);
    if (botError) return interaction.reply({ embeds: [errorEmbed(botError)], ephemeral: true });

    await interaction.deferReply({ ephemeral: true });

    try {
      const messages = await interaction.channel.messages.fetch({ limit: 100 });
      let toDelete = [...messages.values()];
      if (user) toDelete = toDelete.filter((m) => m.author.id === user.id);
      toDelete = toDelete.slice(0, amount);

      const deleted = await interaction.channel.bulkDelete(toDelete, true);
      await interaction.editReply({
        embeds: [successEmbed(`Deleted ${deleted.size} message(s)${user ? ` from **${user.tag}**` : ''}.`)],
      });
    } catch (err) {
      console.error(err);
      await interaction.editReply({
        embeds: [errorEmbed('Failed to delete messages. Note: messages older than 14 days cannot be bulk deleted.')],
      });
    }
  },
};
