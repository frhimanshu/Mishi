const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  MessageFlags
} = require("discord.js");
const { convertTime } = require("../../utils/convert.js");

const PINK = 0xfce0e5;

module.exports = {
  name: "playerSkip",
  run: async (client, player) => {
    try {
      if (!player.queue.previous) {
        player.queue.previous = [];
      }

      if (player.queue.current) {
        player.queue.previous.push(player.queue.current);
      }

      const channel = client.channels.cache.get(player.textId);
      if (!channel) return;

      const messages = await channel.messages.fetch({ limit: 20 });
      const queueMsg = messages.find(m =>
        m.author.id === client.user.id &&
        m.components.length > 0 &&
        Date.now() - m.createdTimestamp < 60000
      );

      if (!queueMsg) return;

      const queue = player.queue.tracks;
      const current = player.queue.current;

      if (!current) {
        const container = new ContainerBuilder()
          .setAccentColor(PINK)
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent("### Nothing Playing")
          )
          .addSeparatorComponents(new SeparatorBuilder())
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent("Nothing is playing right now.")
          );

        return queueMsg.edit({
          components: [container],
          flags: MessageFlags.IsComponentsV2,
          allowedMentions: { parse: [] }
        }).catch(() => { });
      }

      const multiple = 10;
      const currDuration = convertTime(current.length || 0);

      const container = new ContainerBuilder()
        .setAccentColor(PINK)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent("### Now Playing")
        )
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            `**\`0\` | \`${current.title}\` - \`[${currDuration}]\`**`
          )
        );

      if (queue.length > 0) {
        const queueText = queue.slice(0, multiple).map((track, i) =>
          `**\`${i + 1}\` | \`${track.title}\` - \`[${convertTime(track.length)}]\`**`
        ).join("\n");

        container
          .addSeparatorComponents(new SeparatorBuilder())
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(`### Up Next\n${queueText}`)
          );
      }

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("previous")
          .setLabel("Previous")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("home")
          .setLabel("Home")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("next")
          .setLabel("Next")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("close")
          .setLabel("Close")
          .setStyle(ButtonStyle.Danger)
      );

      if (queue.length > 10) {
        container
          .addSeparatorComponents(new SeparatorBuilder())
          .addActionRowComponents(row);
      }

      await queueMsg.edit({
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
      }).catch(() => { });

    } catch (error) {
      client.logger.log(
        `Player | Skip handler failed | Guild: ${player?.guildId} | ${error.stack || error.message}`,
        "error"
      );
    }
  }
};
