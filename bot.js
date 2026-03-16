require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SlashCommandBuilder,
  REST,
  Routes,
} = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

// Channel IDs for routing approved / declined briefs
const APPROVED_CHANNEL = '1482473453440209098';
const DECLINED_CHANNEL = '1482473926255710270';

// Register slash commands on startup
client.once('ready', async () => {
  console.log(`✅ ECLIPSE bot online as ${client.user.tag}`);

  const commands = [
    new SlashCommandBuilder()
      .setName('review')
      .setDescription('Review the latest project brief with Approve / Decline / View Social buttons'),
  ];

  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_BOT_TOKEN);
  try {
    await rest.put(Routes.applicationCommands(client.user.id), {
      body: commands.map((c) => c.toJSON()),
    });
    console.log('✅ Slash commands registered');
  } catch (err) {
    console.error('Failed to register commands:', err.message);
  }
});

client.on('interactionCreate', async (interaction) => {
  // ── Handle /review command ──────────────────────
  if (interaction.isChatInputCommand() && interaction.commandName === 'review') {
    // Find the most recent webhook embed in the channel
    const messages = await interaction.channel.messages.fetch({ limit: 20 });
    const briefMsg = messages.find(
      (m) => m.webhookId && m.embeds[0]?.title?.includes('ECLIPSE')
    );

    if (!briefMsg) {
      await interaction.reply({ content: 'No pending briefs found in this channel.', ephemeral: true });
      return;
    }

    const channelField = briefMsg.embeds[0].fields.find((f) => f.name.includes('Channel'));
    const channelUrl = channelField?.value ?? 'https://discord.gg/QjE5KuqA';

    // Rebuild the brief embed so it's attached to the bot's reply
    const briefEmbed = EmbedBuilder.from(briefMsg.embeds[0]);

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`approve_${briefMsg.id}`)
        .setLabel('Approve')
        .setEmoji('✅')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`decline_${briefMsg.id}`)
        .setLabel('Decline')
        .setEmoji('❌')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setLabel('View Social')
        .setEmoji('🔗')
        .setStyle(ButtonStyle.Link)
        .setURL(channelUrl),
    );

    await interaction.reply({ embeds: [briefEmbed], components: [row] });
    return;
  }

  // ── Handle button clicks ────────────────────────
  if (!interaction.isButton()) return;
  const { customId, message } = interaction;

  const isApprove = customId.startsWith('approve_');
  const isDecline = customId.startsWith('decline_');
  if (!isApprove && !isDecline) return;

  // The embed on the bot's reply message has the brief details
  const briefEmbed = message.embeds[0];

  // Build forwarding embed
  const forwardEmbed = new EmbedBuilder()
    .setColor(isApprove ? 0x22c55e : 0xef4444)
    .setTitle(isApprove ? '✅ Approved Brief' : '❌ Declined Brief')
    .setDescription(`${isApprove ? 'Approved' : 'Declined'} by **${interaction.user.displayName}**`)
    .setTimestamp();

  if (briefEmbed) {
    forwardEmbed.addFields(
      briefEmbed.fields.map((f) => ({ name: f.name, value: f.value, inline: f.inline }))
    );
  }

  // Send to the appropriate channel
  const targetChannelId = isApprove ? APPROVED_CHANNEL : DECLINED_CHANNEL;
  try {
    const targetChannel = await client.channels.fetch(targetChannelId);
    await targetChannel.send({ embeds: [forwardEmbed] });
  } catch (err) {
    console.error(`Failed to forward brief to ${targetChannelId}:`, err.message);
  }

  // Update the button message
  const statusEmbed = new EmbedBuilder()
    .setColor(isApprove ? 0x22c55e : 0xef4444)
    .setTitle(isApprove ? '✅ Brief Approved' : '❌ Brief Declined')
    .setDescription(`**${isApprove ? 'Approved' : 'Declined'}** by ${interaction.user.displayName}`)
    .setTimestamp();

  const disabledRow = new ActionRowBuilder().addComponents(
    message.components[0].components.map((btn) => {
      const builder = ButtonBuilder.from(btn);
      if (btn.style !== ButtonStyle.Link) builder.setDisabled(true);
      return builder;
    }),
  );

  await interaction.update({
    embeds: [statusEmbed],
    components: [disabledRow],
  });
});

client.login(process.env.DISCORD_BOT_TOKEN);
