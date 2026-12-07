const {
    ContainerBuilder,
    TextDisplayBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    SeparatorBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    MessageFlags,
    PermissionsBitField
} = require("discord.js");
const { convertTime } = require("../../utils/convert.js");
const { resolveSong, rankTracks } = require("../../utils/musicResolver");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;
const DEFAULT_ENGINE = "spsearch";

const URL_PATTERNS = [
    "youtube.com", "youtu.be", "music.youtube.com",
    "spotify.com", "music.apple.com", "deezer.com",
    "jiosaavn.com", "gaana.com", "soundcloud.com"
];

function isUrl(query) {
    return /^https?:\/\//.test(query) || URL_PATTERNS.some(p => query.includes(p));
}

function getSearchEngine(client, userId, query) {
    if (isUrl(query)) return undefined;

    try {
        const userPref = client.db.userpreferences.get(userId);
        if (userPref?.musicSource) return userPref.musicSource;
    } catch (error) {
        console.error("Error fetching user preference:", error);
    }

    return DEFAULT_ENGINE;
}

function cleanAuthorName(author, maxLength = 22) {
    if (!author) return "Unknown Artist";
    let cleaned = author.replace(/\s*-\s*Topic\s*$/i, "").trim();

    if (cleaned.includes(",")) {
        const artists = cleaned.split(",").map(a => a.trim()).filter(Boolean);
        cleaned = artists.length > 1 ? `${artists[0]} & others` : artists[0];
    }

    return cleaned.length > maxLength ? cleaned.substring(0, maxLength - 1) + "…" : cleaned;
}

function truncateTitle(title, maxLength = 36) {
    if (!title) return "Unknown Title";
    return title.length > maxLength ? title.substring(0, maxLength - 1) + "…" : title;
}



function getCleanThumbnail(thumbnailUrl) {
    if (!thumbnailUrl) return null;

    if (thumbnailUrl.includes("i.ytimg.com") || thumbnailUrl.includes("img.youtube.com")) {
        const videoIdMatch = thumbnailUrl.match(/vi\/([^/]+)\//);
        if (videoIdMatch?.[1]) {
            return `https://i.ytimg.com/vi/${videoIdMatch[1]}/maxresdefault.jpg`;
        }
    }

    return thumbnailUrl;
}

function getSourceName(track) {
    const raw = (track.sourceName || "").toLowerCase();
    if (raw.includes("spotify")) return "Spotify";
    if (raw.includes("youtube_music") || raw.includes("ytmusic")) return "YouTube Music";
    if (raw.includes("youtube")) return "YouTube";
    if (raw.includes("apple")) return "Apple Music";
    if (raw.includes("deezer")) return "Deezer";
    if (raw.includes("jiosaavn") || raw.includes("jio")) return "JioSaavn";
    if (raw.includes("gaana")) return "Gaana";
    if (raw.includes("soundcloud")) return "SoundCloud";
    return "Unknown";
}

function header(title, requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### ${title}\n-# Requested by **${requestedBy}**`);
}

function footer() {
    return new TextDisplayBuilder().setContent(FOOTER_TEXT);
}

function buildNoticeContainer(title, body, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(title, requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());
}

function buildTrackContainer(track, position, requestedBy) {
    const titleLine = new TextDisplayBuilder()
        .setContent(
            `**[${truncateTitle(track.title)}](${track.uri})**\n` +
            `by ${cleanAuthorName(track.author)}`
        );

    const statusLabel = position === 0 ? "Status" : "Position";
    const statusValue = position === 0 ? "Now Playing" : `#${position}`;

    const statsBlock = new TextDisplayBuilder()
        .setContent(
            `> **${statusLabel}:** ${statusValue}\n` +
            `> **Duration:** ${convertTime(track.length)}\n` +
            `> **Source:** ${getSourceName(track)}`
        );

    const section = new SectionBuilder().addTextDisplayComponents(titleLine);

    const cleanThumbnail = getCleanThumbnail(track.thumbnail || track.artworkUrl);
    if (cleanThumbnail) {
        section.setThumbnailAccessory(new ThumbnailBuilder().setURL(cleanThumbnail));
    }

    const container = new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header("Added to Queue", requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addSectionComponents(section)
        .addTextDisplayComponents(statsBlock);

    if (position > 0) {
        const buttonRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`remove_${track.identifier}_${position}`)
                .setLabel("Remove")
                .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId(`playnext_${track.identifier}_${position}`)
                .setLabel("Play Next")
                .setStyle(ButtonStyle.Success)
                .setDisabled(position === 1)
        );

        container
            .addSeparatorComponents(new SeparatorBuilder())
            .addActionRowComponents(buttonRow);
    }

    container
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());

    return container;
}

function buildPlaylistContainer(count, playlistName, requestedBy) {
    const body = `> Queued **${count}** track${count === 1 ? "" : "s"} from **${playlistName}**`;
    return buildNoticeContainer("Playlist Queued", body, requestedBy);
}

function attachRemovePlayNextCollector(replyMsg, track, position, player, client, requestedBy) {
    if (position <= 0 || !replyMsg) return;

    const collector = replyMsg.createMessageComponentCollector({
        filter: (i) => i.user.id === requestedBy.id,
        time: 300000
    });

    collector.on("collect", async (interaction) => {
        if (!interaction.member.voice.channel || interaction.member.voice.channel.id !== player.voiceId) {
            return interaction.reply({
                components: [buildNoticeContainer("Queue Update", `> You must be in my voice channel to use this.`, interaction.user.username)],
                flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        }

        const parts = interaction.customId.split("_");
        const action = parts[0];
        const identifier = parts.slice(1, -1).join("_");

        try {
            const trackIndex = player.queue.findIndex(t => t.identifier === identifier);

            if (trackIndex === -1) {
                return interaction.reply({
                    components: [buildNoticeContainer("Queue Update", `> This track is no longer in the queue.`, interaction.user.username)],
                    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                });
            }

            let body;
            if (action === "remove") {
                const removedTrack = player.queue[trackIndex];
                player.queue.splice(trackIndex, 1);
                body = `> Removed **[${truncateTitle(removedTrack.title)}](${removedTrack.uri})** from the queue.`;
            } else if (action === "playnext") {
                const trackToMove = player.queue[trackIndex];
                player.queue.splice(trackIndex, 1);
                player.queue.unshift(trackToMove);
                body = `> Moved **[${truncateTitle(trackToMove.title)}](${trackToMove.uri})** to next in queue.`;
            } else {
                return;
            }

            await interaction.deferUpdate().catch(() => { });
            await interaction.message.edit({
                components: [buildNoticeContainer("Queue Update", body, interaction.user.username)],
                flags: MessageFlags.IsComponentsV2
            }).catch(() => { });

            interaction.message.actionTaken = true;
        } catch (err) {
            console.error(`Error handling ${action}:`, err);
        }
    });

    collector.on("end", () => {
        if (replyMsg && !replyMsg.deleted && !replyMsg.actionTaken) {
            replyMsg.edit({
                components: [buildTrackContainer(track, position, requestedBy.username)],
                flags: MessageFlags.IsComponentsV2
            }).catch(() => { });
        }
    });
}

async function handlePlay({ guild, channel: textChannel, member, author, rawQuery, client, updateStatus }) {
    let query = rawQuery.trim().replace(/[<>]/g, "");
    const markdownMatch = query.match(/\[.*?\]\((https?:\/\/.*?)\)/);
    if (markdownMatch) query = markdownMatch[1];

    if (!query) {
        return updateStatus({
            components: [buildNoticeContainer(
                "Play",
                `> **Usage:** \`play <song name/URL>\`\n> **Example:** \`play imagine dragons believer\``,
                author.username
            )],
            flags: MessageFlags.IsComponentsV2
        });
    }

    const voiceChannel = member.voice.channel;
    if (!voiceChannel) {
        return updateStatus({
            components: [buildNoticeContainer("Play", `> You need to be in a voice channel first.`, author.username)],
            flags: MessageFlags.IsComponentsV2
        });
    }

    if (!guild.members.me.permissions.has([PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.Speak])) {
        return updateStatus({
            components: [buildNoticeContainer("Play", `> I don't have enough permissions. Please grant me \`Connect\` and \`Speak\`.`, author.username)],
            flags: MessageFlags.IsComponentsV2
        });
    }

    await updateStatus({
        components: [buildNoticeContainer("Play", `> Searching for **${query}**...`, author.username)],
        flags: MessageFlags.IsComponentsV2
    });

    const resolvePromise = isUrl(query)
        ? Promise.resolve(null)
        : resolveSong(client, query).catch(() => null);

    const { hasAvailableNodes } = require("../../utils/nodeUtils");

    if (!hasAvailableNodes(client.manager)) {
        return updateStatus({
            components: [buildNoticeContainer("Play", `> The music server is currently unavailable. Please try again later.`, author.username)],
            flags: MessageFlags.IsComponentsV2
        });
    }

    let player = client.manager.players.get(guild.id);

    if (!player && client.manager.shoukaku?.players?.has(guild.id)) {
        await client.manager.shoukaku.leaveVoiceChannel(guild.id).catch(() => { });
        await new Promise(resolve => setTimeout(resolve, 500));
    }

    if (!player) {
        try {
            player = await client.manager.createPlayer({
                guildId: guild.id,
                voiceId: voiceChannel.id,
                textId: textChannel.id,
                volume: 80,
                deaf: true,
            });
        } catch (createError) {
            console.error("Player creation error:", createError);

            try {
                const { recreatePlayer } = require("../../utils/playerUtils");
                player = await recreatePlayer(client, guild.id, voiceChannel.id, textChannel.id);
            } catch (retryError) {
                console.error("Automated fix failed:", retryError);
                throw new Error(`Voice connection failed: ${createError.message}`);
            }
        }
    } else {
        if (player.voiceId !== voiceChannel.id) {
            return updateStatus({
                components: [buildNoticeContainer("Play", `> I'm already connected to a different voice channel.`, author.username)],
                flags: MessageFlags.IsComponentsV2
            });
        }

        if (player.textId !== textChannel.id) {
            player.textId = textChannel.id;
        }
    }

    const currentQueueSize = player.queue.size;
    const isPlaying = player.playing || player.paused;

    const searchEngine = getSearchEngine(client, author.id, query);

    const resolved = await resolvePromise;

    let searchResult;
    try {
        searchResult = await player.search(resolved?.searchQuery || query, { requester: author, engine: searchEngine });
    } catch (err) {
        console.error("Search error:", err);
        searchResult = { tracks: [] };
    }

    if (resolved?.searchQuery && !searchResult?.tracks?.length) {
        try {
            searchResult = await player.search(query, { requester: author, engine: searchEngine });
        } catch (err) {
            console.error("Search error:", err);
            searchResult = { tracks: [] };
        }
    }

    if (!searchResult?.tracks?.length) {
        return updateStatus({
            components: [buildNoticeContainer("Play", `> No results found for **${query}**.`, author.username)],
            flags: MessageFlags.IsComponentsV2
        });
    }

    if (searchResult.type === "PLAYLIST") {
        for (const track of searchResult.tracks) {
            player.queue.add(track);
        }

        try {
            if (!player.playing && !player.paused) await player.play();
        } catch (playError) {
            const { handleSessionError, recreatePlayer } = require("../../utils/playerUtils");

            if (await handleSessionError(playError, player, client)) {
                player = await recreatePlayer(client, guild.id, voiceChannel.id, textChannel.id);
                for (const track of searchResult.tracks) player.queue.add(track);
                await player.play();
            } else {
                throw playError;
            }
        }

        return updateStatus({
            components: [buildPlaylistContainer(searchResult.tracks.length, searchResult.playlistName, author.username)],
            flags: MessageFlags.IsComponentsV2
        });
    }

    const track = rankTracks(searchResult.tracks, resolved)[0];
    const position = currentQueueSize + (isPlaying ? 1 : 0);
    player.queue.add(track);

    try {
        if (!player.playing && !player.paused) await player.play();
    } catch (playError) {
        const { handleSessionError, recreatePlayer } = require("../../utils/playerUtils");

        if (await handleSessionError(playError, player, client)) {
            player = await recreatePlayer(client, guild.id, voiceChannel.id, textChannel.id);
            player.queue.add(track);
            await player.play();
        } else {
            throw playError;
        }
    }

    const replyMsg = await updateStatus({
        components: [buildTrackContainer(track, position, author.username)],
        flags: MessageFlags.IsComponentsV2
    });

    attachRemovePlayNextCollector(replyMsg, track, position, player, client, author);
}

module.exports = {
    name: "play",
    category: "Music",
    aliases: ["p"],
    cooldown: 3,
    description: "Plays a song or playlist.",
    inVoiceChannel: true,
    sameVoiceChannel: true,
    botPerms: ["EmbedLinks", "Connect", "Speak"],

    slashOptions: [
        {
            name: "song",
            description: "Song name or URL to play",
            type: 3,
            required: true,
            autocomplete: true
        }
    ],

    autocomplete: async (interaction, client) => {
        const focusedValue = interaction.options.getFocused();

        if (!focusedValue || focusedValue.length < 2 || isUrl(focusedValue)) {
            return interaction.respond([]);
        }

        try {
            const searchEngine = getSearchEngine(client, interaction.user.id, focusedValue);

            const searchPromise = client.manager.search(focusedValue, {
                engine: searchEngine,
                requester: interaction.user
            });

            const timeoutPromise = new Promise((resolve) => {
                setTimeout(() => resolve({ tracks: [] }), 2500);
            });

            const searchResult = await Promise.race([searchPromise, timeoutPromise]);
            const tracks = searchResult.tracks || [];

            if (tracks.length === 0) {
                return interaction.respond([]).catch(() => { });
            }

            const choices = tracks.slice(0, 25).map(track => {
                const title = (track.title || "Unknown").substring(0, 80);
                const author = (track.author || "Unknown").substring(0, 15);
                const rawValue = track.uri || track.identifier || `${searchEngine}:${track.title}`;

                return {
                    name: `${title} - ${author}`,
                    value: rawValue.length > 100 ? rawValue.substring(0, 100) : rawValue
                };
            });

            await interaction.respond(choices).catch(() => { });
        } catch (error) {
            console.error("Autocomplete error:", error);
            await interaction.respond([]).catch(() => { });
        }
    },

    async slashExecute(interaction, client) {
        const query = interaction.options.getString("song");
        await interaction.deferReply();

        const updateStatus = async (payload) => interaction.editReply(payload);

        try {
            await handlePlay({
                guild: interaction.guild,
                channel: interaction.channel,
                member: interaction.member,
                author: interaction.user,
                rawQuery: query,
                client,
                updateStatus
            });
        } catch (error) {
            console.error("Error in slash play command:", error);
            await handlePlayError(error, updateStatus, interaction.user.username);
        }
    },

    async execute(message, args, client, prefix) {
        let statusMsg = null;

        const updateStatus = async (payload) => {
            if (statusMsg) {
                statusMsg = await statusMsg.edit(payload).catch(() =>
                    message.channel.send({ ...payload, allowedMentions: { parse: [] } })
                );
            } else {
                statusMsg = await message.reply({ ...payload, allowedMentions: { repliedUser: false, parse: [] } }).catch(() =>
                    message.channel.send({ ...payload, allowedMentions: { parse: [] } })
                );
            }
            return statusMsg;
        };

        try {
            await handlePlay({
                guild: message.guild,
                channel: message.channel,
                member: message.member,
                author: message.author,
                rawQuery: args.join(" "),
                client,
                updateStatus
            });
        } catch (error) {
            console.error("Error in play command:", error);
            await handlePlayError(error, updateStatus, message.author.username);

            const activePlayer = client.manager.players.get(message.guild.id);
            if (activePlayer) {
                try {
                    await activePlayer.destroy();
                } catch (destroyError) {
                    console.error("Failed to destroy player:", destroyError);
                    client.manager.players.delete(message.guild.id);
                }
            }
        }
    },
};

async function handlePlayError(error, updateStatus, requestedBy) {
    let errorMessage;
    if (error.code === "UND_ERR_CONNECT_TIMEOUT" || error.message?.includes("fetch failed")) {
        errorMessage = "The music server is currently unreachable. Please try again or contact support.";
    } else {
        errorMessage = `An error occurred: ${error.message}`;
    }

    try {
        await updateStatus({
            components: [buildNoticeContainer("Play", `> ${errorMessage}`, requestedBy)],
            flags: MessageFlags.IsComponentsV2
        });
    } catch (replyError) {
        console.error("Failed to send error message:", replyError);
    }
}
