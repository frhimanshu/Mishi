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


const VOICE_FAILURE_HINTS = [
  "missing connection endpoint",
  "Session not found",
  "voice connection",
];

module.exports = {
  name: "ready",
  run: async (client, name) => {
    client.logger.log(line(name, "Connected"), "ready");
    client.logger.log(
      line(name, "Auto Reconnect | Collecting 24/7 player data"),
      "log",
    );

    const maindata = client.db.twofourseven.getAll();
    client.logger.log(
      line(
        name,
        maindata.length
          ? `Auto Reconnect | Found ${maindata.length} queue${maindata.length > 1 ? "s" : ""}, resuming all`
          : "Auto Reconnect | Found 0 queues",
      ),
      "ready",
    );

    for (const data of maindata) {
      try {
       
        if (client.manager.players.has(data.guildId)) continue;

        const channel = client.channels.cache.get(data.textId);
        const voice = client.channels.cache.get(data.voiceId);

        if (!channel || !voice) {
          client.logger.log(
            line(name, `Auto Reconnect | Channels not found | Guild: ${data.guildId} | Database entry removed`),
            "warn",
          );
          client.db.twofourseven.delete(data.guildId);
          continue;
        }

        const guild = voice.guild;
        const botMember = guild.members.cache.get(client.user.id);

        if (!botMember) {
          client.logger.log(
            line(name, `Auto Reconnect | Bot not in guild | Guild: ${data.guildId} | Database entry removed`),
            "warn",
          );
          client.db.twofourseven.delete(data.guildId);
          continue;
        }

        const permissions = voice.permissionsFor(botMember);
        if (!permissions || !permissions.has(["Connect", "Speak"])) {
          client.logger.log(
            line(name, `Auto Reconnect | Missing voice permissions | Guild: ${data.guildId} | Database entry removed`),
            "warn",
          );
          client.db.twofourseven.delete(data.guildId);
          continue;
        }

        await client.manager.createPlayer({
          guildId: data.guildId,
          voiceId: data.voiceId,
          textId: data.textId,
          deaf: true,
          volume: 80,
        });

        client.logger.log(
          line(name, `Auto Reconnect | Reconnected | ${voice.name} in ${guild.name}`),
          "ready",
        );

        await new Promise((resolve) =>
          setTimeout(resolve, Math.floor(Math.random() * (780 - 500 + 1)) + 500),
        );
      } catch (error) {
        const message = error?.message || "";

        if (VOICE_FAILURE_HINTS.some((hint) => message.includes(hint))) {
          client.logger.log(
            line(name, `Auto Reconnect | Voice connection failed | Guild: ${data.guildId} | Database entry removed`),
            "warn",
          );
          try {
            client.db.twofourseven.delete(data.guildId);
          } catch (deleteError) {
            client.logger.log(
              line(name, `Auto Reconnect | Failed to remove database entry | Guild: ${data.guildId}`),
              "error",
            );
          }
        } else {
          client.logger.log(
            line(name, `Auto Reconnect | Failed | Guild: ${data.guildId} | ${message}`),
            "error",
          );
          console.error("[Auto Reconnect Error]", error);
        }
      }
    }
  },
};
