const {
  WebhookClient,
  ComponentType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  EmbedBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SectionBuilder,
  ThumbnailBuilder
} = require("discord.js");

const { player_create } = require("../../config").Webhooks;
const { updatePanel } = require("./panelUpdater");

const PINK = 0xfce0e5;

function noticeContainer(title, message) {
  return new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(message));
}

function replyNotice(interaction, title, message) {
  return interaction.reply({
    components: [noticeContainer(title, message)],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    allowedMentions: { parse: [] }
  });
}

function replyTrackNotice(interaction, title, message, track) {
  const thumbnail = getCleanThumbnail(
    track.thumbnail ||
    track.artworkUrl ||
    track.image ||
    track.info?.artworkUrl ||
    track.info?.thumbnail
  );

  const container = new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder());

  const body = new TextDisplayBuilder().setContent(message);

  if (thumbnail) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(body)
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnail))
    );
  } else {
    container.addTextDisplayComponents(body);
  }

  return interaction.reply({
    components: [container],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    allowedMentions: { parse: [] }
  });
}

const createButtonRow = (client, paused) => {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(paused ? "resume" : "pause")
      .setLabel(paused ? "Play" : "Pause")
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId("previous")
      .setLabel("Previous")
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId("skip")
      .setLabel("Skip")
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId("like")
      .setLabel("Like")
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId("stop")
      .setLabel("Stop")
      .setStyle(ButtonStyle.Danger)
  );
};

function formatDuration(ms) {
  if (!ms || ms === 0) return "Unknown";

  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}:${String(minutes % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

function cleanAuthorName(author) {
  if (!author) return "Unknown Artist";

  return author
    .replace(/\s*-\s*Topic\s*$/i, "")
    .trim();
}

function truncateTitle(title, maxLength = 34) {
  if (!title) return "Unknown Title";

  if (title.length <= maxLength) {
    return title;
  }

  return title.substring(0, maxLength) + "...";
}

function getCleanThumbnail(thumbnailUrl) {
  if (!thumbnailUrl) return null;

  if (
    thumbnailUrl.includes("i.ytimg.com") ||
    thumbnailUrl.includes("img.youtube.com")
  ) {
    const videoIdMatch =
      thumbnailUrl.match(/vi\/([^\/]+)\//);

    if (videoIdMatch && videoIdMatch[1]) {
      return `https://i.ytimg.com/vi/${videoIdMatch[1]}/maxresdefault.jpg`;
    }
  }

  return thumbnailUrl;
}

function getQueueTracks(player) {
  const queue = player?.queue;
  if (!queue) return [];
  if (Array.isArray(queue.tracks)) return queue.tracks;
  if (Array.isArray(queue)) return queue;
  return Array.from(queue);
}

function buildNextSongText(player) {
  const queueTracks = getQueueTracks(player);
  const count = queueTracks.length;
  const countText = `${count} ${count === 1 ? "song" : "songs"} in queue`;

  const next = queueTracks[0];
  if (!next) {
    return `**Nothing up next** \u2022 ${countText}`;
  }

  const nextTitle = truncateTitle(
    next.title || next.info?.title,
    24
  ).replace(/[\[\]]/g, "");

  const nextUrl = next.uri || next.url || next.info?.uri || null;

  return (
    `**${nextUrl ? `[${nextTitle}](${nextUrl})` : nextTitle}** \u2022 ${countText}`
  );
}

function buildNowPlayingContainer(client, track, paused, player) {
  const title =
    truncateTitle(
      track.title ||
      track.info?.title
    );

  const author =
    cleanAuthorName(
      track.author ||
      track.info?.author
    );

  const requester =
    track.requester?.username ||
    track.requester?.globalName ||
    "Unknown";

  const duration =
    formatDuration(
      track.length ||
      track.duration ||
      track.info?.length ||
      0
    );

  const trackUrl =
    track.uri ||
    track.url ||
    null;

  const thumbnail =
    getCleanThumbnail(
      track.thumbnail ||
      track.artworkUrl ||
      track.image ||
      track.info?.artworkUrl ||
      track.info?.thumbnail
    );

  const status =
    paused
      ? "Paused"
      : "Playing";

  const titleDisplay =
    new TextDisplayBuilder()
      .setContent(
        `**Now Playing**\n` +
        `### ${trackUrl ? `[${title}](${trackUrl})` : title}\n` +
        `by **${author}**`
      );

  const infoDisplay =
    new TextDisplayBuilder()
      .setContent(
        `\`${status}\`  \u2022  \`${duration}\`\n` +
        `Requested by **${requester}**`
      );

  const section =
    new SectionBuilder()
      .addTextDisplayComponents(
        titleDisplay,
        infoDisplay
      );

  if (thumbnail) {
    section.setThumbnailAccessory(
      new ThumbnailBuilder()
        .setURL(thumbnail)
    );
  }

  const container =
    new ContainerBuilder()
      .setAccentColor(PINK)
      .addSectionComponents(
        section
      )
      .addSeparatorComponents(
        new SeparatorBuilder()
      )
      .addTextDisplayComponents(
        new TextDisplayBuilder()
          .setContent(buildNextSongText(player))
      )
      .addSeparatorComponents(
        new SeparatorBuilder()
      )
      .addActionRowComponents(
        createButtonRow(
          client,
          paused
        )
      );

  return container;
}

async function sendNowPlaying(client, player, track) {
  try {
    const channel =
      client.channels.cache.get(
        player.textId
      );

    if (!channel) {
      return null;
    }

    const container =
      buildNowPlayingContainer(
        client,
        track,
        player.paused || false,
        player
      );

    try {
      const message =
        await channel.send({
          components: [
            container
          ],
          flags:
            MessageFlags.IsComponentsV2,
          allowedMentions: { parse: [] }
        });

      player.data?.set(
        "currentTrack",
        track
      );

      return message;
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

async function updateNowPlayingButtons(client, player, paused) {
  try {
    const nowPlayingMsg =
      player.data?.get(
        "message"
      );

    if (!nowPlayingMsg) {
      return;
    }

    const track =
      player.data?.get(
        "currentTrack"
      ) ||
      player.queue?.current;

    if (!track) {
      return;
    }

    const container =
      buildNowPlayingContainer(
        client,
        track,
        paused,
        player
      );

    await nowPlayingMsg
      .edit({
        components: [
          container
        ],
        flags:
          MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
      })
      .catch(() => {});
  } catch {}
}

async function handleButtonInteraction(interaction, player, client) {
  try {
    switch (interaction.customId) {
      case "pause":
        if (player.paused) {
          return interaction.deferUpdate();
        }

        player.pause(true);

        await updateNowPlayingButtons(
          client,
          player,
          true
        );

        await interaction.deferUpdate();
        break;

      case "resume":
        if (!player.paused) {
          return interaction.deferUpdate();
        }

        player.pause(false);

        await updateNowPlayingButtons(
          client,
          player,
          false
        );

        await interaction.deferUpdate();
        break;

      case "skip":
        if (!player.queue?.current) {
          return interaction.deferUpdate();
        }

        player.skip();

        await interaction.deferUpdate();
        break;

      case "stop":
        try {
          player.queue?.clear();

          if (player.setLoop) {
            player.setLoop("none");
          } else {
            player.loop = "none";
          }

          const {
            safeDestroyPlayer
          } = require(
            "../../utils/playerUtils"
          );

          await safeDestroyPlayer(player);

          await interaction.deferUpdate();
        } catch {
          await interaction.deferUpdate();
        }

        break;

      case "previous": {
        const history =
          player.data?.get("history") || [];

        if (history.length === 0) {
          return replyNotice(
            interaction,
            "No Previous Track",
            "No previous track was found in the history."
          );
        }

        const lastHistoryTrack =
          history[history.length - 1];

        try {
          const result =
            await client.manager.search(
              lastHistoryTrack.uri,
              { requester: interaction.user }
            );

          if (
            result &&
            result.tracks &&
            result.tracks.length > 0
          ) {
            player.queue.unshift(result.tracks[0]);

            history.pop();

            player.data?.set("history", history);

            await player.skip();
          }
        } catch (error) {
          client.logger.log(
            `Player | Could not load previous track | Guild: ${player.guildId} | ${error.message}`,
            "error"
          );
        }

        await interaction.deferUpdate();
        break;
      }

      case "like": {
        const currentLikeTrack = player.queue?.current;

        if (!currentLikeTrack) {
          return interaction.deferUpdate();
        }

        try {
          const songs =
            client.db.liked.get(interaction.user.id) || [];

          const alreadyLiked =
            songs.some(
              song =>
                song.url ===
                (currentLikeTrack.uri || currentLikeTrack.url)
            );

          if (alreadyLiked) {
            return replyTrackNotice(
              interaction,
              "Already in Favourites",
              `\`${currentLikeTrack.title}\` is already in your favourite list.`,
              currentLikeTrack
            );
          }

          songs.push({
            title: currentLikeTrack.title,
            url: currentLikeTrack.uri || currentLikeTrack.url,
            duration: currentLikeTrack.length || currentLikeTrack.duration,
            thumbnail:
              currentLikeTrack.thumbnail ||
              currentLikeTrack.artworkUrl ||
              currentLikeTrack.image,
            author: currentLikeTrack.author,
            addedAt: new Date().toISOString()
          });

          client.db.liked.set(interaction.user.id, songs);

          return replyTrackNotice(
            interaction,
            "Added to Favourites",
            `Added \`${currentLikeTrack.title}\` to your favourite list.`,
            currentLikeTrack
          );
        } catch (dbError) {
          client.logger.log(
            `Player | Like button failed | User: ${interaction.user.id} | ${dbError.message}`,
            "error"
          );

          return replyNotice(
            interaction,
            "Could Not Save",
            "Failed to save the song to your favourites. Please try again."
          ).catch(() => {});
        }
      }

      default:
        return replyNotice(
          interaction,
          "Unknown Button",
          "This button is not recognised."
        );
    }
  } catch (error) {
    const container = noticeContainer(
      "Interaction Error",
      "An error occurred while processing your request."
    );

    if (!interaction.replied && !interaction.deferred) {
      try {
        await interaction.reply({
          components: [container],
          flags:
            MessageFlags.IsComponentsV2 |
            MessageFlags.Ephemeral,
          allowedMentions: { parse: [] }
        });
      } catch {}
    } else {
      try {
        await interaction.editReply({
          components: [container],
          flags: MessageFlags.IsComponentsV2
        });
      } catch {}
    }
  }
}

function setupMessageCollector(client, player, message) {
  try {
    const track = player.queue?.current;

    const collector =
      message.createMessageComponentCollector({
        time: Math.min(
          track?.length || track?.duration || 600000,
          900000
        ),
        componentType: ComponentType.Button
      });

    player.data?.set("collector", collector);

    collector.on("collect", async interaction => {
      try {
        if (
          !client.manager.players.get(player.guildId) ||
          player.state === "DESTROYED"
        ) {
          return replyNotice(
            interaction,
            "No Player",
            "There is no active player in this server."
          );
        }

        const userVoiceId = interaction.member?.voice?.channelId;
        if (!userVoiceId) {
          return replyNotice(
            interaction,
            "Voice Channel Required",
            "You must be in a voice channel to use these controls."
          );
        }

        if (userVoiceId !== player.voiceId) {
          return replyNotice(
            interaction,
            "Wrong Voice Channel",
            `You must be in the same voice channel as me (<#${player.voiceId}>) to use these controls.`
          );
        }

        await handleButtonInteraction(
          interaction,
          player,
          client
        );
      } catch (interactionError) {
        if (!interaction.replied && !interaction.deferred) {
          await replyNotice(
            interaction,
            "Interaction Error",
            "An error occurred while processing your request."
          ).catch(() => {});
        }
      }
    });

    collector.on("end", () => {
      player.data?.delete("collector");
    });
  } catch {}
}

async function updateVoiceStatus(client, player, track) {
  try {
    if (!player.voiceId) {
      return;
    }

    if (
      player.state === "DESTROYED" ||
      player.state === "DISCONNECTED"
    ) {
      return;
    }

    await client.rest
      .put(
        `/channels/${player.voiceId}/voice-status`,
        {
          body: {
            status:
              `<a:dance:1550170171031949363> Playing **${track.title}**`
          }
        }
      )
      .catch(error => {
        client.logger.log(
          `Voice Status | Failed to update | Guild: ${player.guildId} | ${error.message || error}`,
          "error"
        );
      });
  } catch (error) {
    client.logger.log(
      `Voice Status | Exception | Guild: ${player.guildId} | ${error.message || error}`,
      "error"
    );
  }
}

module.exports = {
  name: "playerStart",

  run: async (client, player, track) => {
    try {
      if (player.data?.get("migrating")) {
        player.data.delete("migrating");
        return;
      }

      const guild = client.guilds.cache.get(player.guildId);
      if (!guild) return;

      if (!player.data?.get("playerStarted")) {
        player.data?.set("playerStarted", true);

        if (player_create) {
          const webhook = new WebhookClient({ url: player_create });

          const embed =
            new EmbedBuilder()
              .setColor(PINK)
              .setAuthor({
                name: "Player Started",
                iconURL: client.user.displayAvatarURL()
              })
              .setDescription(
                `**Server:** \`${guild.name}\`\n**ID:** \`${player.guildId}\``
              );

          webhook.send({ embeds: [embed] }).catch(() => {});
        }
      }

      const currentTrack = track || player.queue?.current;

      if (currentTrack) {
        await handleTrackStart(client, player, currentTrack);
      }
    } catch {}
  }
};

async function handleTrackStart(client, player, track) {
  try {
    if (!track) return;

    player.data?.delete("playerEmptyProcessed");

    const oldCollector = player.data?.get("collector");
    if (oldCollector) {
      oldCollector.stop();
      player.data?.delete("collector");
    }

    const oldMessage = player.data?.get("message");
    if (oldMessage) {
      player.data?.delete("message");
      oldMessage.delete().catch(() => {});
    }

    if (client.voiceHealthMonitor) {
      client.voiceHealthMonitor.updateActivity(player.guildId);
    }

    const message = await sendNowPlaying(client, player, track);

    if (!message) return;

    player.data?.set("message", message);
    setupMessageCollector(client, player, message);

    Promise.all([
      updateVoiceStatus(client, player, track),
      updatePanel(client, player, track)
    ]).catch(() => {});
  } catch (error) {
    client.logger.log(
      `Player | Track start failed | Guild: ${player?.guildId} | ${error.stack || error.message}`,
      "error"
    );
  }
}

module.exports.updateNowPlayingButtons = updateNowPlayingButtons;
