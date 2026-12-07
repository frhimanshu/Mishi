const { ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, MessageFlags } = require("discord.js");
const { hasAvailableNodes } = require("../../utils/nodeUtils");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function buildNotice(body) {
    return new ContainerBuilder()
        .setAccentColor(PINK)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent("### Music Request"))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

async function sendTemp(channel, body, ms = 6000) {
    const sent = await channel.send({
        components: [buildNotice(body)],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
    }).catch(() => null);
    if (sent) setTimeout(() => sent.delete().catch(() => {}), ms);
}

async function getOrCreatePlayer(client, guildId, voiceId, textId) {
    let player = client.manager.players.get(guildId);
    if (player) return { player, existed: true };

    const shoukaku = client.manager.shoukaku;
    if (
        shoukaku?.players?.has(guildId) ||
        shoukaku?.connections?.has(guildId)
    ) {
        await shoukaku.leaveVoiceChannel(guildId).catch(() => {});
        await new Promise(r => setTimeout(r, 500));
    }

    try {
        player = await client.manager.createPlayer({
            guildId,
            voiceId,
            textId,
            volume: 80,
            deaf: true,
        });
        return { player, existed: false };
    } catch (err) {
        console.error("[Panel] createPlayer first attempt failed:", err.message);

        const isRetryable =
            err.code === "UND_ERR_CONNECT_TIMEOUT" ||
            err.message?.includes("fetch failed") ||
            (err.status === 404 && err.message?.includes("Session not found"));

        if (!isRetryable) throw err;

        console.log("[Panel] Retrying player creation for guild", guildId);

        if (client.manager.players.has(guildId)) {
            const stale = client.manager.players.get(guildId);
            await stale.destroy().catch(() => {
                client.manager.players.delete(guildId);
            });
        }

        await new Promise(r => setTimeout(r, 1000));

        player = await client.manager.createPlayer({
            guildId,
            voiceId,
            textId,
            volume: 80,
            deaf: true,
        });

        return { player, existed: false };
    }
}

module.exports = {
    name: "messageCreate",
    run: async (client, message) => {
        if (message.author.bot || !message.guild) return;

        const panel = client.db.panels?.get(message.guild.id);
        if (!panel || message.channel.id !== panel.channelId) return;

        const query = message.content?.trim();
        if (!query) return;

        await message.delete().catch(() => {});

        const voiceChannel = message.member?.voice?.channel;
        if (!voiceChannel) {
            return sendTemp(message.channel, "Join a voice channel first, then type the song name here.");
        }

        if (!client.manager) {
            return sendTemp(message.channel, "The music engine is not ready. Please try again shortly.");
        }

        if (!hasAvailableNodes(client.manager)) {
            return sendTemp(message.channel, "The music server is currently unavailable. Please try again later.");
        }

        const existingPlayer = client.manager.players.get(message.guild.id);
        if (existingPlayer && voiceChannel.id !== existingPlayer.voiceId) {
            return sendTemp(message.channel, "You must be in the same voice channel as the bot to request music.");
        }

        try {
            const { player } = await getOrCreatePlayer(
                client,
                message.guild.id,
                voiceChannel.id,
                panel.channelId
            );

            if (!player) {
                return sendTemp(message.channel, "I couldn't connect to the voice channel. Check my permissions and try again.");
            }

            let searchEngine = "ytmsearch";
            try {
                const pref = client.db.userpreferences?.get(message.author.id);
                if (pref?.musicSource) searchEngine = pref.musicSource;
            } catch {}

            const isUrl = /^https?:\/\//.test(query);

            let result;
            try {
                result = await client.manager.search(query, {
                    requester: message.author,
                    engine: isUrl ? undefined : searchEngine,
                });
            } catch (searchErr) {
                console.error("[Panel] Search failed:", searchErr.message);
                result = { tracks: [] };
            }

            if (!result?.tracks?.length) {
                return sendTemp(message.channel, `No results found for **${query.slice(0, 150)}**. Try another song name.`);
            }

            if (result.type === "PLAYLIST") {
                for (const track of result.tracks) player.queue.add(track);
            } else {
                player.queue.add(result.tracks[0]);
            }

            if (!player.playing && !player.paused) {
                await player.play();
            }

            const added = result.type === "PLAYLIST"
                ? `**${result.tracks.length}** tracks from \`${result.playlistName}\``
                : `**${result.tracks[0].title}**`;

            return sendTemp(message.channel, `Added ${added} to the queue.`);

        } catch (err) {
            console.error("[Panel] Fatal error:", err);
            return sendTemp(message.channel, "I couldn't connect or play. Check the console for details.");
        }
    }
};
