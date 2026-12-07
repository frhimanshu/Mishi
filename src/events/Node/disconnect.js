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


module.exports = {
  name: "disconnect",
  run: async (client, name, players, moved) => {
    if (!Array.isArray(players)) {
      client.logger.log(
        line(name, "Disconnect payload was invalid, players is not an array"),
        "error",
      );
      return;
    }
    if (moved) return;

    for (const player of players) {
      try {
        const kazagumoPlayer = client.manager.players.get(player.guildId);
        player.connection.disconnect();

        await notify(
          client,
          kazagumoPlayer?.textId,
          "Node Disconnected",
          `The audio node **${name}** went offline.\nPlayback has been stopped in this server. Please start the music again in a moment.`,
        );
      } catch (error) {
        client.logger.log(
          line(name, `Failed to disconnect player ${player?.guildId}: ${error.message}`),
          "error",
        );
      }
    }

    client.logger.log(
      line(name, `Disconnected | Players affected: ${players.length}`),
      "warn",
    );
  },
};
