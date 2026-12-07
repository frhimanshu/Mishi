const { hasAvailableNodes } = require("./nodeUtils");
const { handleSessionError, recreatePlayer } = require("./playerUtils");

async function ensurePlayer(client, guild, voiceChannel, textChannel) {
    let player = client.manager.players.get(guild.id);

    if (!player && client.manager.shoukaku?.players?.has(guild.id)) {
        await client.manager.shoukaku.leaveVoiceChannel(guild.id).catch(() => {});
        await new Promise((resolve) => setTimeout(resolve, 500));
    }

    if (!player) {
        player = await client.manager.createPlayer({
            guildId: guild.id,
            voiceId: voiceChannel.id,
            textId: textChannel.id,
            volume: 80,
            deaf: true,
        });
    } else if (player.textId !== textChannel.id) {
        player.textId = textChannel.id;
    }

    return player;
}

async function resolveSpotifyTracks(client, tracks, requester, options = {}) {
    const limit = options.limit ?? 100;
    const concurrency = options.concurrency ?? 4;
    const engine = options.engine;

    const slice = tracks.slice(0, limit);
    const resolved = new Array(slice.length).fill(null);
    let cursor = 0;

    const worker = async () => {
        while (cursor < slice.length) {
            const index = cursor++;
            const track = slice[index];
            const query = [track.name, track.artist].filter(Boolean).join(" ").trim();
            if (!query) continue;

            try {
                const result = await client.manager.search(query, { requester, engine });
                resolved[index] = result?.tracks?.[0] || null;
            } catch (_) {
                resolved[index] = null;
            }
        }
    };

    await Promise.all(
        new Array(Math.min(concurrency, slice.length || 1)).fill(0).map(() => worker())
    );

    return resolved.filter(Boolean);
}

async function queueAndPlay(client, player, guild, voiceChannel, textChannel, tracks) {
    for (const track of tracks) player.queue.add(track);

    try {
        if (!player.playing && !player.paused) await player.play();
        return player;
    } catch (error) {
        if (await handleSessionError(error, player, client)) {
            const recreated = await recreatePlayer(client, guild.id, voiceChannel.id, textChannel.id);
            for (const track of tracks) recreated.queue.add(track);
            await recreated.play();
            return recreated;
        }

        throw error;
    }
}

module.exports = { hasAvailableNodes, ensurePlayer, resolveSpotifyTracks, queueAndPlay };
