const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SectionBuilder,
    MessageFlags
} = require('discord.js');
const { convertTime } = require("../../utils/convert.js");
const { resolveSong, rankTracks } = require("../../utils/musicResolver");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;
const PER_PAGE = 5;
const DEFAULT_ENGINE = 'spsearch';

const SOURCE_NAMES = {
    'ytmsearch': 'YouTube Music',
    'ytsearch': 'YouTube',
    'spsearch': 'Spotify',
    'amsearch': 'Apple Music',
    'dzsearch': 'Deezer',
    'jssearch': 'JioSaavn',
    'gnsearch': 'Gaana',
    'scsearch': 'SoundCloud'
};

function getUserEngine(client, userId) {
    try {
        const pref = client.db.userpreferences.get(userId);
        if (pref?.musicSource && SOURCE_NAMES[pref.musicSource]) return pref.musicSource;
    } catch (error) {
        console.error('Error fetching user preference:', error);
    }

    return DEFAULT_ENGINE;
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

module.exports = {
    name: 'search',
    category: 'Music',
    aliases: ['find'],
    cooldown: 5,
    description: 'Search for songs and artists and add them to queue',
    inVoiceChannel: true,
    sameVoiceChannel: true,

    slashOptions: [
        {
            name: 'song',
            description: 'The song you want to search for',
            type: 3,
            required: true
        }
    ],

    async slashExecute(interaction, client) {
        const query = interaction.options.getString('song');
        return module.exports.runSearch(interaction, client, query, true);
    },

    async execute(message, args, client, prefix) {
        if (!args.length) {
            const body =
                `> **Usage:** \`${prefix}search <song name>\`\n` +
                `> **Example:** \`${prefix}search imagine dragons believer\``;

            return message.reply({
                components: [buildNoticeContainer('Search', body, message.author.username)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const query = args.join(' ');
        return module.exports.runSearch(message, client, query, false);
    },

    async runSearch(context, client, query, isSlash) {
        const author = isSlash ? context.user : context.author;
        const requestedBy = author.username;
        const guildId = context.guild.id;

        if (isSlash && !context.deferred) await context.deferReply();

        const searchEngine = getUserEngine(client, author.id);

        const statusOptions = {
            components: [buildNoticeContainer('Search', `> Searching for **${query}** on **${SOURCE_NAMES[searchEngine]}**...`, requestedBy)],
            flags: MessageFlags.IsComponentsV2
        };
        if (!isSlash) statusOptions.allowedMentions = { repliedUser: false, parse: [] };

        const responseMsg = isSlash ? await context.editReply(statusOptions) : await context.reply(statusOptions);

        await runResultsFlow({ context, client, query, isSlash, author, requestedBy, guildId, searchEngine, responseMsg });
    }
};

async function runResultsFlow({ context, client, query, isSlash, author, requestedBy, guildId, searchEngine, responseMsg }) {
    let player = client.manager.players.get(guildId);
    const channel = isSlash ? context.member.voice.channel : context.member.voice.channel;

    if (!player) {
        player = await client.manager.createPlayer({
            guildId,
            voiceId: channel.id,
            textId: context.channel.id,
            volume: 80,
            deaf: true,
        });
    }

    const node = [...client.manager.shoukaku.nodes.values()][0];
    if (!node) {
        return responseMsg.edit({
            components: [buildNoticeContainer('Search', `> No music node is currently available.`, requestedBy)],
            flags: MessageFlags.IsComponentsV2
        }).catch(() => { });
    }

    const searchTracks = async (q, engine) => {
        let res = await player.search(q, { requester: author, engine });
        return res?.tracks || [];
    };

    const resolved = await resolveSong(client, query).catch(() => null);

    let mode = 'songs';
    let songs = await searchTracks(resolved?.searchQuery || query, searchEngine);
    if (!songs.length && resolved?.searchQuery) songs = await searchTracks(query, searchEngine);
    songs = rankTracks(songs, resolved);
    let artists = [];
    let page = 0;


    if (songs.length === 0) {
        return responseMsg.edit({
            components: [buildNoticeContainer('Search', `> No results found for **${query}** on **${SOURCE_NAMES[searchEngine]}**.`, requestedBy)],
            flags: MessageFlags.IsComponentsV2
        }).catch(() => { });
    }

    const generateContainer = (p, byUser) => {
        const container = new ContainerBuilder().setAccentColor(PINK)
            .addTextDisplayComponents(header('Search Results', byUser || requestedBy))
            .addSeparatorComponents(new SeparatorBuilder());

        const modeRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('mode_songs').setLabel('Songs').setStyle(mode === 'songs' ? ButtonStyle.Primary : ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId('mode_artists').setLabel('Artists').setStyle(mode === 'artists' ? ButtonStyle.Primary : ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId('delete_search').setLabel('Close').setStyle(ButtonStyle.Danger)
        );
        container.addActionRowComponents(modeRow);
        container.addSeparatorComponents(new SeparatorBuilder());

        const start = p * PER_PAGE;

        if (mode === 'songs') {
            const currentTracks = songs.slice(start, start + PER_PAGE);
            const totalPages = Math.max(1, Math.ceil(songs.length / PER_PAGE));

            currentTracks.forEach((track, i) => {
                const index = start + i + 1;
                const duration = convertTime(track.length || 0);
                const authorName = (track.author || 'Unknown Artist').replace(/\s*-\s*Topic\s*$/i, '').trim();

                const section = new SectionBuilder().addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(`> **${index}.** [${track.title}](${track.uri})`),
                    new TextDisplayBuilder().setContent(`> ${authorName} • \`${duration}\``)
                );

                section.setButtonAccessory(
                    new ButtonBuilder().setCustomId(`add_track_${index - 1}`).setLabel('Add').setStyle(ButtonStyle.Secondary)
                );
                container.addSectionComponents(section);
            });

            container.addSeparatorComponents(new SeparatorBuilder());
            container.addTextDisplayComponents(new TextDisplayBuilder().setContent(
                `-# Page \`${p + 1}/${totalPages}\` • \`${songs.length}\` results • ${SOURCE_NAMES[searchEngine]}`
            ));
        } else {
            const currentArtists = artists.slice(start, start + PER_PAGE);
            const totalPages = Math.max(1, Math.ceil(artists.length / PER_PAGE));

            currentArtists.forEach((artist, i) => {
                const index = start + i + 1;
                const section = new SectionBuilder().addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(`> **${index}.** ${artist.author || artist.title}`)
                );

                section.setButtonAccessory(
                    new ButtonBuilder().setCustomId(`view_artist_${index - 1}`).setLabel('View').setStyle(ButtonStyle.Secondary)
                );
                container.addSectionComponents(section);
            });

            container.addSeparatorComponents(new SeparatorBuilder());
            container.addTextDisplayComponents(new TextDisplayBuilder().setContent(
                `-# Page \`${p + 1}/${totalPages}\` • \`${artists.length}\` results • ${SOURCE_NAMES[searchEngine]}`
            ));
        }

        container.addSeparatorComponents(new SeparatorBuilder());
        container.addTextDisplayComponents(footer());

        return container;
    };

    const generateButtons = (p, disabled = false) => {
        const currentCount = mode === 'songs' ? songs.length : artists.length;
        const totalPages = Math.max(1, Math.ceil(currentCount / PER_PAGE));

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('prev').setLabel('Previous').setStyle(ButtonStyle.Secondary).setDisabled(disabled || p === 0),
            new ButtonBuilder().setCustomId('next').setLabel('Next').setStyle(ButtonStyle.Secondary).setDisabled(disabled || p === totalPages - 1),
            new ButtonBuilder().setCustomId('last').setLabel('Last').setStyle(ButtonStyle.Secondary).setDisabled(disabled || p === totalPages - 1)
        );

        if (mode === 'songs') {
            row.addComponents(
                new ButtonBuilder().setCustomId('queue_all').setLabel('Queue All').setStyle(ButtonStyle.Success).setDisabled(disabled || songs.length === 0)
            );
        }

        return row;
    };

    const updateMainMessage = async (i, byUser) => {
        const options = {
            components: [generateContainer(page, byUser), generateButtons(page)],
            flags: MessageFlags.IsComponentsV2
        };
        if (i) {
            await i.editReply(options).catch(() => { });
        } else {
            await responseMsg.edit(options).catch(() => { });
        }
    };

    await responseMsg.edit({
        components: [generateContainer(page), generateButtons(page)],
        flags: MessageFlags.IsComponentsV2
    });

    const mainCollector = responseMsg.createMessageComponentCollector({
        filter: (i) => i.user.id === author.id,
        time: 300000
    });

    mainCollector.on('collect', async (i) => {
        const byUser = i.user.username;

        if (i.customId === 'delete_search') {
            mainCollector.stop();
            return i.message.delete().catch(() => { });
        }

        if (i.customId === 'mode_songs') {
            await i.deferUpdate().catch(() => { });
            if (mode !== 'songs') { mode = 'songs'; page = 0; }
            await updateMainMessage(i, byUser);
        } else if (i.customId === 'mode_artists') {
            await i.deferUpdate().catch(() => { });
            if (mode !== 'artists') {
                mode = 'artists';
                page = 0;
                if (artists.length === 0) artists = await searchTracks(query, searchEngine);
            }
            await updateMainMessage(i, byUser);
        } else if (i.customId === 'prev') {
            await i.deferUpdate().catch(() => { });
            const count = mode === 'songs' ? songs.length : artists.length;
            const total = Math.max(1, Math.ceil(count / PER_PAGE));
            page = page > 0 ? page - 1 : total - 1;
            await updateMainMessage(i, byUser);
        } else if (i.customId === 'next') {
            await i.deferUpdate().catch(() => { });
            const count = mode === 'songs' ? songs.length : artists.length;
            const total = Math.max(1, Math.ceil(count / PER_PAGE));
            page = page + 1 < total ? page + 1 : 0;
            await updateMainMessage(i, byUser);
        } else if (i.customId === 'last') {
            await i.deferUpdate().catch(() => { });
            const count = mode === 'songs' ? songs.length : artists.length;
            page = Math.max(1, Math.ceil(count / PER_PAGE)) - 1;
            await updateMainMessage(i, byUser);
        } else if (i.customId.startsWith('add_track_')) {
            await i.deferUpdate().catch(() => { });
            const index = parseInt(i.customId.split('_')[2]);
            const track = songs[index];
            if (!track) return;
            player.queue.add(track);
            if (!player.playing && !player.paused) await player.play();

            return i.channel.send({
                components: [buildNoticeContainer('Search', `> Added **[${track.title}](${track.uri})** to the queue.`, byUser)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        } else if (i.customId === 'queue_all') {
            await i.deferUpdate().catch(() => { });
            songs.forEach(t => player.queue.add(t));
            if (!player.playing && !player.paused) await player.play();

            return i.channel.send({
                components: [buildNoticeContainer('Search', `> Added all \`${songs.length}\` tracks to the queue.`, byUser)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        } else if (i.customId.startsWith('view_artist_')) {
            try {
                await i.deferReply({ ephemeral: true });
                const index = parseInt(i.customId.split('_')[2]);
                const artist = artists[index];

                if (!artist) {
                    return i.editReply({
                        components: [buildNoticeContainer('Search', `> Artist data not found. Please try searching again.`, byUser)],
                        flags: MessageFlags.IsComponentsV2
                    });
                }

                const artistTracks = await searchTracks(artist.author || artist.title, searchEngine);

                if (!artistTracks || artistTracks.length === 0) {
                    return i.editReply({
                        components: [buildNoticeContainer('Search', `> No tracks found for this artist.`, byUser)],
                        flags: MessageFlags.IsComponentsV2
                    });
                }

                let artistPage = 0;

                const generateArtistContainer = (ap) => {
                    const start = ap * PER_PAGE;
                    const currentTracks = artistTracks.slice(start, start + PER_PAGE);
                    const totalPages = Math.max(1, Math.ceil(artistTracks.length / PER_PAGE));

                    const container = new ContainerBuilder().setAccentColor(PINK)
                        .addTextDisplayComponents(header(artist.author || artist.title, byUser))
                        .addSeparatorComponents(new SeparatorBuilder());

                    currentTracks.forEach((track, idx) => {
                        const tIdx = start + idx + 1;
                        const section = new SectionBuilder().addTextDisplayComponents(
                            new TextDisplayBuilder().setContent(`> **${tIdx}.** [${track.title}](${track.uri})`),
                            new TextDisplayBuilder().setContent(`> \`${convertTime(track.length)}\``)
                        );
                        section.setButtonAccessory(
                            new ButtonBuilder().setCustomId(`add_art_${start + idx}`).setLabel('Add').setStyle(ButtonStyle.Secondary)
                        );
                        container.addSectionComponents(section);
                    });

                    container.addSeparatorComponents(new SeparatorBuilder());
                    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Page \`${ap + 1}/${totalPages}\``));
                    container.addSeparatorComponents(new SeparatorBuilder());
                    container.addTextDisplayComponents(footer());
                    return container;
                };

                const generateArtistButtons = (ap, disabled = false) => {
                    const totalPages = Math.max(1, Math.ceil(artistTracks.length / PER_PAGE));
                    return new ActionRowBuilder().addComponents(
                        new ButtonBuilder().setCustomId('aprev').setLabel('Previous').setStyle(ButtonStyle.Secondary).setDisabled(disabled || ap === 0),
                        new ButtonBuilder().setCustomId('anext').setLabel('Next').setStyle(ButtonStyle.Secondary).setDisabled(disabled || ap === totalPages - 1),
                        new ButtonBuilder().setCustomId('alast').setLabel('Last').setStyle(ButtonStyle.Secondary).setDisabled(disabled || ap === totalPages - 1),
                        new ButtonBuilder().setCustomId('aall').setLabel('Queue All').setStyle(ButtonStyle.Success).setDisabled(disabled)
                    );
                };

                const artistMsg = await i.editReply({
                    components: [generateArtistContainer(0), generateArtistButtons(0)],
                    flags: MessageFlags.IsComponentsV2
                });

                const artistCollector = artistMsg.createMessageComponentCollector({ time: 120000 });

                artistCollector.on('collect', async (ai) => {
                    if (ai.customId === 'aprev') {
                        await ai.deferUpdate().catch(() => { });
                        artistPage = artistPage > 0 ? artistPage - 1 : Math.max(1, Math.ceil(artistTracks.length / PER_PAGE)) - 1;
                    } else if (ai.customId === 'anext') {
                        await ai.deferUpdate().catch(() => { });
                        artistPage = (artistPage + 1) % Math.max(1, Math.ceil(artistTracks.length / PER_PAGE));
                    } else if (ai.customId === 'alast') {
                        await ai.deferUpdate().catch(() => { });
                        artistPage = Math.max(1, Math.ceil(artistTracks.length / PER_PAGE)) - 1;
                    } else if (ai.customId.startsWith('add_art_')) {
                        await ai.deferUpdate().catch(() => { });
                        const trackIdx = parseInt(ai.customId.split('_')[2]);
                        const track = artistTracks[trackIdx];
                        player.queue.add(track);
                        if (!player.playing && !player.paused) await player.play();

                        return ai.channel.send({
                            components: [buildNoticeContainer('Search', `> Added **[${track.title}](${track.uri})** to the queue.`, ai.user.username)],
                            flags: MessageFlags.IsComponentsV2,
                            allowedMentions: { parse: [] }
                        });
                    } else if (ai.customId === 'aall') {
                        await ai.deferUpdate().catch(() => { });
                        artistTracks.forEach(t => player.queue.add(t));
                        if (!player.playing && !player.paused) await player.play();

                        return ai.channel.send({
                            components: [buildNoticeContainer('Search', `> Added all \`${artistTracks.length}\` tracks to the queue.`, ai.user.username)],
                            flags: MessageFlags.IsComponentsV2,
                            allowedMentions: { parse: [] }
                        });
                    } else {
                        return;
                    }

                    await ai.editReply({
                        components: [generateArtistContainer(artistPage), generateArtistButtons(artistPage)],
                        flags: MessageFlags.IsComponentsV2
                    }).catch(() => { });
                });

                artistCollector.on('end', () => {
                    i.editReply({
                        components: [generateArtistContainer(artistPage), generateArtistButtons(artistPage, true)],
                        flags: MessageFlags.IsComponentsV2
                    }).catch(() => { });
                });

            } catch (error) {
                console.error('Error in artist view:', error);
                return i.editReply({
                    components: [buildNoticeContainer('Search', `> Something went wrong while loading artist tracks.`, byUser)],
                    flags: MessageFlags.IsComponentsV2
                }).catch(() => { });
            }
        }
    });

    mainCollector.on('end', () => {
        responseMsg.edit({
            components: [generateContainer(page), generateButtons(page, true)],
            flags: MessageFlags.IsComponentsV2
        }).catch(() => { });
    });
}
