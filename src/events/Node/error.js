const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  MessageFlags,
} = require("discord.js");

const RESET = "\x1b[0m";
const PINK = 0xfce0e5;

function paint(text) {
  const r = (PINK >> 16) & 255;
  const g = (PINK >> 8) & 255;
  const b = PINK & 255;
  return `\x1b[38;2;${r};${g};${b}m${text}${RESET}`;
}

function line(name, message) {
  return `${paint("[Lavalink]")} ${paint(name)} | ${message}`;
}

async function notify(client, textId, title, body) {
  try {
    if (!textId) return;
    const channel = client.channels.cache.get(textId);
    if (!channel || typeof channel.send !== "function") return;

    const container = new ContainerBuilder()
      .setAccentColor(PINK)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`### ${title}`),
      )
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(body));

    await channel
      .send({
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] },
      })
      .catch(() => null);
  } catch {
  }
}


const lastErrorTime = new Map();
const ERROR_THROTTLE_MS = 60000;

module.exports = {
  name: "error",
  run: async (client, name, error) => {
    const errorKey = `${name}_${error?.code || error?.message}`;
    const now = Date.now();
    const lastTime = lastErrorTime.get(errorKey) || 0;

    if (error?.code === "ETIMEDOUT" || error?.message?.includes("ETIMEDOUT")) {
      if (now - lastTime < ERROR_THROTTLE_MS) {
        return;
      }
      lastErrorTime.set(errorKey, now);
      client.logger.log(
        line(name, "Connection timed out | Retrying automatically"),
        "warn",
      );
      return;
    }

    client.logger.log(
      line(name, `Error | ${error?.message || error}`),
      "error",
    );

    if (error?.message?.includes("Session not found")) {
      client.logger.log(
        line(name, "Session lost | Cleaning up affected players"),
        "warn",
      );

      const players = [...client.manager.players.values()];

      for (const player of players) {
        try {
          if (player.node && player.node.name === name) {
            client.logger.log(
              line(name, `Cleaning up player | Guild: ${player.guildId}`),
              "warn",
            );

            await notify(
              client,
              player.textId,
              "Session Lost",
              `The audio node **${name}** lost its session.\nThe player in this server has been reset. Please start the music again.`,
            );

            player.destroy().catch(() => {
              client.manager.players.delete(player.guildId);
              if (client.manager.shoukaku) {
                client.manager.shoukaku
                  .leaveVoiceChannel(player.guildId)
                  .catch(() => null);
              }
            });

            if (client.voiceHealthMonitor) {
              client.voiceHealthMonitor.stopMonitoring(player.guildId);
            }
          }
        } catch (cleanupError) {
          client.logger.log(
            line(name, `Cleanup failed | Guild: ${player.guildId} | ${cleanupError.message}`),
            "error",
          );
        }
      }
    }
  },
};
