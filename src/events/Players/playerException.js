const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  MessageFlags
} = require("discord.js");

const PINK = 0xfce0e5;

function sendNotice(channel, title, message) {
  if (!channel) return;

  const container = new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(message));

  channel.send({
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] }
  }).catch(() => null);
}

module.exports = {
  name: "playerException",
  run: async (client, player, reason) => {
    try {
      client.logger.log(
        `Player | Exception | Guild: ${player?.guildId} | ${JSON.stringify(reason)}`,
        "error"
      );

      const guild = client.guilds.cache.get(player.guildId);
      if (!guild) return;
      const channel = client.channels.cache.get(player.textId);
      const currentTrack = player.queue.current;

      const cause = String(reason.exception?.cause ?? "");
      const isScriptError = cause.includes("ScriptExtractionException");
      const is403Error = cause.includes("Not success status code: 403");

      if ((isScriptError || is403Error) && currentTrack) {
        const searchQuery = `${currentTrack.title} ${currentTrack.author}`;

        const engines = is403Error
          ? ["ytmsearch", "ytsearch", "scsearch", "spsearch"]
          : ["ytmsearch", "spsearch", "scsearch"];

        let searchResult = { tracks: [] };
        for (const engine of engines) {
          searchResult = await client.manager.search(searchQuery, {
            engine,
            requester: currentTrack.requester,
          }).catch(() => ({ tracks: [] }));

          if (searchResult.tracks.length > 0) break;
        }

        if (searchResult.tracks.length > 0) {
          if (is403Error) {
            sendNotice(
              channel,
              "Source Blocked",
              `The source was blocked (403).\n\n> *Retrying from an alternative source*.`
            );
          } else {
            sendNotice(
              channel,
              "Source Restricted",
              `YouTube restricted this track.\n\n> *Using an alternative source*.`
            );
          }

          player.queue.unshift(searchResult.tracks[0]);

          if (player.playing) {
            player.skip();
          } else {
            await player.play();
          }

          return;
        }

        sendNotice(
          channel,
          "Track Unavailable",
          `Could not play this track, no working source was found.\n\n> Skipping to the next track.`
        );

        if (player.queue.length > 0) {
          player.skip();
        }
        return;
      }

      if (player && !player.destroyed) {
        sendNotice(
          channel,
          "Playback Error",
          `A playback error occurred.\n\n> Skipping the current track.`
        );

        if (player.queue.length > 0) {
          player.skip();
        } else {
          try {
            await player.destroy();
          } catch (e) {
            if (client.manager.players.has(player.guildId)) {
              client.manager.players.delete(player.guildId);
            }
            if (client.manager.shoukaku) {
              client.manager.shoukaku.leaveVoiceChannel(player.guildId).catch(() => null);
            }
          }
        }
      }
    } catch (err) {
      client.logger.log(
        `Player | Exception handler failed | ${err.stack || err.message}`,
        "error"
      );
    }
  },
};
