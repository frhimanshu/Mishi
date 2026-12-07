const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  MessageFlags
} = require("discord.js");

const PINK = 0xfce0e5;
async function sendNotice(client, player, title, message) {
  const channel = client.channels.cache.get(player.textId);
  if (!channel) return;

  const container = new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(message));

  await channel.send({
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] }
  }).catch(() => null);
}

async function resetPlayer(client, player) {
  try {
    await player.destroy(player.guildId);
  } catch (e) {
    if (client.manager.players.has(player.guildId)) {
      client.manager.players.delete(player.guildId);
    }
    if (client.manager.shoukaku) {
      client.manager.shoukaku.leaveVoiceChannel(player.guildId).catch(() => null);
    }
  }
}

module.exports = {
  name: "playerError",
  run: async (client, player, type, error) => {
    try {
      client.logger.log(
        `Player | Error | Guild: ${player.guildId} | Type: ${type} | ${error?.message || error}`,
        "error"
      );

      const guild = client.guilds.cache.get(player.guildId);
      if (!guild) return;

      switch (type) {
        case "TrackStuckEvent":
          if (player.queue.length > 0) {
            await sendNotice(
              client,
              player,
              "Track Stuck",
              `The current track got stuck.\n\n> Skipping to the next track.`
            );
            player.skip();
            return;
          }
          break;

        case "TrackLoadFailed":
          if (player.queue.length > 0) {
            await sendNotice(
              client,
              player,
              "Track Load Failed",
              `Failed to load the track.\n\n> Skipping to the next track.`
            );
            player.skip();
            return;
          }
          break;

        default:
          await sendNotice(
            client,
            player,
            "Player Error",
            `An unexpected error occurred.\n\n> The player will be reset.`
          );
          await resetPlayer(client, player);
      }
    } catch (err) {
      client.logger.log(
        `Player | Error handler failed | Guild: ${player?.guildId} | ${err.stack || err.message}`,
        "error"
      );
      if (player && !player.destroyed) {
        await resetPlayer(client, player);
      }
    }
  },
};
