const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require("discord.js");

const { convertTime } = require("../../utils/convert.js");

module.exports = {
  name: "nowplaying",
  aliases: ["np"],
  category: "Music",
  description: "Show the current playing song",
  args: false,
  usage: "",
  userPerms: [],
  owner: false,
  player: true,
  inVoiceChannel: false,
  sameVoiceChannel: false,
  slashOptions: [],

  async slashExecute(interaction, client) {
    const interactionWrapper = {
      guild: interaction.guild,
      channel: interaction.channel,
      author: interaction.user,
      member: interaction.member,
      createdTimestamp: interaction.createdTimestamp,

      reply: async (options) => {
        if (interaction.deferred) {
          return await interaction.editReply(options);
        }

        if (interaction.replied) {
          return await interaction.followUp(options);
        }

        return await interaction.reply(options);
      }
    };

    const args = [];

    if (interaction.options) {
      const options = interaction.options.data || [];

      for (const option of options) {
        if (option.value !== undefined) {
          args.push(String(option.value));
        }
      }
    }

    return this.execute(
      interactionWrapper,
      args,
      client,
      client.prefix
    );
  },

  async execute(message, args, client, prefix) {
    const player =
      client.manager.players.get(
        message.guild.id
      );

    if (!player || !player.queue.current) {
      const container =
        new ContainerBuilder()
          .addTextDisplayComponents(
            new TextDisplayBuilder()
              .setContent(
                `# Nothing Is Playing\n` +
                `There isn't a track playing in this server right now.`
              )
          )
          .addSeparatorComponents(
            new SeparatorBuilder()
          )
          .addTextDisplayComponents(
            new TextDisplayBuilder()
              .setContent(
                `Start playing something and your current track will appear here.\n\n` +
                `**Mishi Music**\n` +
                `Powered by [DeskHost](https://deskhost.fun/)`
              )
          );

      return message.reply({
        components: [container],
        flags: MessageFlags.IsComponentsV2
      });
    }

    let track =
      player.queue.current;

    const getThumbnail = () => {
      return (
        track.thumbnail ||
        track.artworkUrl ||
        track.info?.artworkUrl ||
        track.info?.thumbnail ||
        null
      );
    };

    const getProgress = () => {
      const duration =
        Number(
          track.length ||
          track.info?.length ||
          0
        );

      const position =
        Math.max(
          0,
          Number(
            player.position || 0
          )
        );

      if (!duration) {
        return {
          position,
          percentage: 0,
          bar: "─────────────────────"
        };
      }

      const percentage =
        Math.min(
          1,
          Math.max(
            0,
            position / duration
          )
        );

      const totalBlocks = 22;

      const filled =
        Math.floor(
          totalBlocks * percentage
        );

      const empty =
        totalBlocks - filled;

      const bar =
        "▬".repeat(
          filled
        ) +
        "🔘" +
        "─".repeat(
          Math.max(
            0,
            empty - 1
          )
        );

      return {
        position,
        percentage,
        bar
      };
    };

    const createButtons = () => {
      return new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(
              `np_artist_${message.id}`
            )
            .setLabel("Artist Info")
            .setStyle(
              ButtonStyle.Secondary
            ),

          new ButtonBuilder()
            .setCustomId(
              `np_duration_${message.id}`
            )
            .setLabel("Duration")
            .setStyle(
              ButtonStyle.Secondary
            ),

          new ButtonBuilder()
            .setCustomId(
              `np_requester_${message.id}`
            )
            .setLabel("Requested By")
            .setStyle(
              ButtonStyle.Secondary
            )
        );
    };

    const createContainer = () => {
      const progress =
        getProgress();

      const title =
        track.title ||
        track.info?.title ||
        "Unknown Track";

      const author =
        cleanAuthorName(
          track.author ||
          track.info?.author
        );

      const requester =
        track.requester;

      const requesterName =
        requester?.username ||
        requester?.globalName ||
        requester?.displayName ||
        "Unknown User";

      const thumbnail =
        getThumbnail();

      const trackLink =
        track.uri
          ? `[${escapeMarkdown(
              title
            )}](${track.uri})`
          : `**${escapeMarkdown(
              title
            )}**`;

      const container =
        new ContainerBuilder();

      const header =
        new TextDisplayBuilder()
          .setContent(
            `# Now Playing\n` +
            `### ${trackLink}\n` +
            `by **${escapeMarkdown(
              author
            )}**`
          );

      if (thumbnail) {
        const thumbnailBuilder =
          new ThumbnailBuilder()
            .setURL(thumbnail);

        const section =
          new SectionBuilder()
            .addTextDisplayComponents(
              header
            )
            .setThumbnailAccessory(
              thumbnailBuilder
            );

        container.addSectionComponents(
          section
        );
      } else {
        container.addTextDisplayComponents(
          header
        );
      }

      const separator1 =
        new SeparatorBuilder();

      const progressDisplay =
        new TextDisplayBuilder()
          .setContent(
            `**Playback**\n` +
            `${progress.bar}\n` +
            `\`${Math.round(
              progress.percentage * 100
            )}%\` • **${escapeMarkdown(
              requesterName
            )}**`
          );

      const separator2 =
        new SeparatorBuilder();

      const footer =
        new TextDisplayBuilder()
          .setContent(
            `**Mishi Music**\n` +
            `Powered by [DeskHost](https://deskhost.fun/)`
          );

      const separator3 =
        new SeparatorBuilder();

      container
        .addSeparatorComponents(
          separator1
        )
        .addTextDisplayComponents(
          progressDisplay
        )
        .addSeparatorComponents(
          separator2
        )
        .addTextDisplayComponents(
          footer
        )
        .addSeparatorComponents(
          separator3
        )
        .addActionRowComponents(
          createButtons()
        );

      return container;
    };

    const npmsg =
      await message.reply({
        components: [
          createContainer()
        ],
        flags:
          MessageFlags.IsComponentsV2
      });

    const collector =
      npmsg.createMessageComponentCollector({
        time: 300000
      });

    collector.on(
      "collect",
      async (interaction) => {
        if (
          !interaction.customId.endsWith(
            message.id
          )
        ) {
          return;
        }

        try {
          if (
            interaction.customId.startsWith(
              "np_artist_"
            )
          ) {
            const artist =
              cleanAuthorName(
                track.author ||
                track.info?.author
              );

            const artistText =
              track.uri
                ? `**Artist:** ${escapeMarkdown(
                    artist
                  )}\n\n[Open Track](${track.uri})`
                : `**Artist:** ${escapeMarkdown(
                    artist
                  )}`;

            return interaction.reply({
              content:
                artistText,
              flags:
                MessageFlags.Ephemeral
            });
          }

          if (
            interaction.customId.startsWith(
              "np_duration_"
            )
          ) {
            const duration =
              convertTime(
                Number(
                  track.length ||
                  track.info?.length ||
                  0
                )
              );

            return interaction.reply({
              content:
                `**Duration:** \`${duration}\``,
              flags:
                MessageFlags.Ephemeral
            });
          }

          if (
            interaction.customId.startsWith(
              "np_requester_"
            )
          ) {
            const requester =
              track.requester;

            const requesterName =
              requester?.username ||
              requester?.globalName ||
              requester?.displayName ||
              "Unknown User";

            const requesterId =
              requester?.id;

            const requesterText =
              requesterId
                ? `**Requested By:** <@${requesterId}>`
                : `**Requested By:** ${escapeMarkdown(
                    requesterName
                  )}`;

            return interaction.reply({
              content:
                requesterText,
              flags:
                MessageFlags.Ephemeral
            });
          }
        } catch (error) {
          console.error(
            "[NowPlaying Button Error]",
            error
          );

          if (
            !interaction.replied &&
            !interaction.deferred
          ) {
            await interaction.reply({
              content:
                "Something went wrong while displaying that information.",
              flags:
                MessageFlags.Ephemeral
            });
          }
        }
      }
    );

    const interval =
      setInterval(
        async () => {
          if (
            !player ||
            !player.playing ||
            !player.queue?.current
          ) {
            clearInterval(
              interval
            );

            collector.stop();

            return;
          }

          if (
            player.queue.current !==
              track
          ) {
            track =
              player.queue.current;
          }

          try {
            await npmsg.edit({
              components: [
                createContainer()
              ],
              flags:
                MessageFlags.IsComponentsV2
            });
          } catch {
            clearInterval(
              interval
            );

            collector.stop();
          }
        },
        2000
      );

    const cleanup = () => {
      clearInterval(
        interval
      );

      collector.stop();
    };

    const playerEndHandler =
      (p) => {
        if (
          p.guildId ===
          message.guild.id
        ) {
          cleanup();
        }
      };

    const playerStopHandler =
      (p) => {
        if (
          p.guildId ===
          message.guild.id
        ) {
          cleanup();
        }
      };

    const playerEmptyHandler =
      (p) => {
        if (
          p.guildId ===
          message.guild.id
        ) {
          cleanup();
        }
      };

    const playerDestroyHandler =
      (p) => {
        if (
          p.guildId ===
          message.guild.id
        ) {
          cleanup();
        }
      };

    client.manager.on(
      "playerEnd",
      playerEndHandler
    );

    client.manager.on(
      "playerStop",
      playerStopHandler
    );

    client.manager.on(
      "playerEmpty",
      playerEmptyHandler
    );

    client.manager.on(
      "playerDestroy",
      playerDestroyHandler
    );

    collector.once(
      "end",
      () => {
        cleanup();

        client.manager.off(
          "playerEnd",
          playerEndHandler
        );

        client.manager.off(
          "playerStop",
          playerStopHandler
        );

        client.manager.off(
          "playerEmpty",
          playerEmptyHandler
        );

        client.manager.off(
          "playerDestroy",
          playerDestroyHandler
        );
      }
    );

    return npmsg;
  }
};

function cleanAuthorName(author) {
  if (!author) {
    return "Unknown";
  }

  return String(author)
    .replace(
      /\s*-\s*Topic\s*$/i,
      ""
    )
    .trim();
}

function escapeMarkdown(text) {
  return String(text || "")
    .replace(
      /([\\`*_{}[\]()<>#+\-.!|])/g,
      "\\$1"
    );
}