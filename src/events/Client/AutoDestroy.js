const { promisify } = require("util");
const Wait = promisify(setTimeout);
const {
  ChannelType,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  MessageFlags
} = require("discord.js");

function sendTempNotice(client, channelId, title, body, ms = 5000) {
  const textChannel = client.channels.cache.get(channelId);
  if (!textChannel) return;

  const container = new ContainerBuilder()
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(body));

  textChannel
    .send({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { parse: [] }
    })
    .then((msg) => setTimeout(() => msg.delete().catch(() => null), ms))
    .catch(() => null);
}

module.exports = {
  name: "voiceStateUpdate",
  run: async (client, oldState, newState) => {
    const guildId = newState.guild.id;
    const player = client.manager.players?.get(guildId);
    const guild = client.guilds.cache.get(guildId);
    const botId = client.user.id;

    if (oldState.id === botId && oldState.channelId && !newState.channelId) {
      try {
        if (client._migratingGuilds?.has(guildId)) return;

        const twoFourSeven = client.db.twofourseven.get(guildId);

        if (twoFourSeven) {
          await Wait(2000);

          const voiceChannel = guild.channels.cache.get(twoFourSeven.voiceId);

          if (voiceChannel && voiceChannel.isVoiceBased()) {
            const existingPlayer = client.manager.players.get(guildId);

            if (!existingPlayer || existingPlayer.state === "DESTROYED") {
              try {
                const botMember = guild.members.me;
                if (!botMember) {
                  console.log(`[247] Bot member not found for guild ${guildId}`);
                  return;
                }

                const permissions = voiceChannel.permissionsFor(botMember);
                if (!permissions || !permissions.has(["Connect", "Speak"])) {
                  console.log(`[247] Missing permissions in voice channel ${voiceChannel.id}`);
                  client.db.twofourseven.delete(guildId);
                  return;
                }

                await client.manager.createPlayer({
                  guildId: guildId,
                  voiceId: twoFourSeven.voiceId,
                  textId: twoFourSeven.textId,
                  volume: 80,
                  deaf: true,
                  mute: false,
                });

                await Wait(1000);

                sendTempNotice(client, twoFourSeven.textId, "24/7 Mode", `> Rejoined <#${twoFourSeven.voiceId}>.`);
              } catch (createError) {
                console.error(`Failed to create player for 247 reconnection:`, createError.message || createError);
                if (createError.message && createError.message.includes("Session not found")) {
                  console.log(`[247] Lavalink session not found, skipping reconnection for guild ${guildId}`);
                }
              }
            } else {
              try {
                existingPlayer.setVoiceChannel(twoFourSeven.voiceId);
                if (existingPlayer.state !== "CONNECTED") {
                  await existingPlayer.connect();
                }

                sendTempNotice(client, twoFourSeven.textId, "24/7 Mode", `> Rejoined <#${twoFourSeven.voiceId}>.`);
              } catch (reconnectError) {
                console.error(`Failed to reconnect existing player:`, reconnectError.message || reconnectError);
              }
            }
            return;
          } else {
            client.db.twofourseven.delete(guildId);
          }
        }

        if (!player) return;

        await client.rest
          .put(`/channels/${player.voiceId}/voice-status`, { body: { status: `` } })
          .catch(() => null);

        await Wait(3000);
        try {
          await player?.destroy();
        } catch (destroyError) {
          if (client.manager.players.has(guildId)) {
            client.manager.players.delete(guildId);
          }
          if (client.manager.shoukaku) {
            await client.manager.shoukaku.leaveVoiceChannel(guildId).catch(() => null);
          }
        }
      } catch (error) {
        console.error(`Error handling voiceStateUpdate (disconnect): ${error}`);
      }
      return;
    }

    if (
      player &&
      oldState.id === botId &&
      oldState.channelId &&
      newState.channelId &&
      oldState.channelId !== newState.channelId
    ) {
      try {
        player.setVoiceChannel(newState.channelId);
        sendTempNotice(client, player.textId, "Voice Channel Moved", `> Moved to <#${newState.channelId}>.`);
      } catch (err) {
        console.error(`Error handling bot moved VC: ${err}`);
      }
    }

    const currentChannel = oldState.channel || newState.channel;
    if (
      player &&
      currentChannel &&
      currentChannel.type === ChannelType.GuildVoice &&
      currentChannel.members.has(botId)
    ) {
      const humanCount = currentChannel.members.filter((m) => !m.user.bot).size;

      if (humanCount === 0 && player.playing) {
        player.pause(true);
        player.data.set("pausedByAlone", true);
        player.data.set("aloneStartTime", Date.now());

        await client.rest
          .put(`/channels/${player.voiceId}/voice-status`, { body: { status: `Paused` } })
          .catch(() => null);

        sendTempNotice(client, player.textId, "Playback Paused", `> Everyone left the voice channel — waiting for listeners.`);

        const destroyTimeout = setTimeout(async () => {
          const activePlayer = client.manager.players.get(guildId);
          const stillInVC = currentChannel.members.has(botId);
          const stillAlone = currentChannel.members.filter((m) => !m.user.bot).size === 0;

          if (activePlayer && stillInVC && stillAlone) {
            const twoFourSeven = client.db.twofourseven.get(guildId);

            if (twoFourSeven) {
              sendTempNotice(client, activePlayer.textId, "Playback Paused", `> Still waiting for listeners. 24/7 mode is active, so I'll stay connected.`);
              return;
            }

            try {
              await activePlayer.destroy();
            } catch (destroyError) {
              if (client.manager.players.has(guildId)) {
                client.manager.players.delete(guildId);
              }
              if (client.manager.shoukaku) {
                await client.manager.shoukaku.leaveVoiceChannel(guildId).catch(() => null);
              }
            }
          }
        }, 1000 * 60);

        player.data.set("aloneTimeout", destroyTimeout);
      } else if (humanCount > 0 && player.paused && player.data.get("pausedByAlone")) {
        const aloneTimeout = player.data.get("aloneTimeout");
        if (aloneTimeout) {
          clearTimeout(aloneTimeout);
          player.data.delete("aloneTimeout");
        }

        player.data.delete("aloneStartTime");

        player.pause(false);
        player.data.delete("pausedByAlone");

        const currentTrack = player.queue?.current;
        if (currentTrack) {
          await client.rest
            .put(`/channels/${player.voiceId}/voice-status`, { body: { status: `Playing ${currentTrack.title}` } })
            .catch(() => null);
        }

        sendTempNotice(client, player.textId, "Playback Resumed", `> Welcome back — resuming playback.`);
      }
    }
  },
};
