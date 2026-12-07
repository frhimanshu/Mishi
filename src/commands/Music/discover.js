const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    MessageFlags
} = require("discord.js");
const LastFM = require("../../utils/lastfm");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

const SOURCE_NAMES = {
    ytmsearch: 'YouTube Music',
    ytsearch: 'YouTube',
    spsearch: 'Spotify',
    amsearch: 'Apple Music',
    dzsearch: 'Deezer',
    jssearch: 'JioSaavn',
    gnsearch: 'Gaana',
    scsearch: 'SoundCloud'
};

function getSourceOptions(client) {
    const platforms = [
        { label: 'YouTube Music', value: 'ytmsearch', emoji: client.emoji?.ytmusic },
        { label: 'YouTube', value: 'ytsearch', emoji: client.emoji?.youtube },
        { label: 'Spotify', value: 'spsearch', emoji: client.emoji?.spotify },
        { label: 'Apple Music', value: 'amsearch', emoji: { id: '1550171999970795521', name: 'Apple_Music' } },
        { label: 'Deezer', value: 'dzsearch', emoji: client.emoji?.deezer },
        { label: 'JioSaavn', value: 'jssearch', emoji: client.emoji?.jiosaavn },
        { label: 'Gaana', value: 'gnsearch', emoji: client.emoji?.gaana },
        { label: 'SoundCloud', value: 'scsearch', emoji: client.emoji?.soundcloud }
    ];
    return platforms.map(({ label, value, emoji }) => emoji ? { label, value, emoji } : { label, value });
}

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Discover\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

module.exports = {
    name: "discover",
    category: "Music",
    aliases: ["ar", "radio"],
    description: "Discover new music from artists similar to your favourite artist",
    inVoiceChannel: true,
    sameVoiceChannel: true,
    botPerms: ["EmbedLinks", "Connect", "Speak"],

    slashOptions: [
        {
            name: "artist",
            description: "The artist you want to discover music like",
            type: 3,
            required: true
        }
    ],

    async slashExecute(interaction, client) {
        const artistName = interaction.options.getString("artist");
        await interaction.deferReply();
        await this.promptSource(interaction, artistName, client, true);
    },

    async execute(message, args, client, prefix) {
        const requestedBy = message.author.username;

        if (!args.join(" ")) {
            const body = `> Please provide an artist name.\n> **Example:** \`${prefix}discover Imagine Dragons\``;
            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        await this.promptSource(message, args.join(" "), client, false);
    },

    async promptSource(context, artistName, client, isSlash) {
        const author = isSlash ? context.user : context.author;
        const row = new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
                .setCustomId('discover_source')
                .setPlaceholder('Select a music source')
                .addOptions(getSourceOptions(client))
        );
        const container = new ContainerBuilder().setAccentColor(PINK)
            .addTextDisplayComponents(header(author.username))
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(`Choose the source to discover music like **${artistName}**.`))
            .addSeparatorComponents(new SeparatorBuilder())
            .addActionRowComponents(row)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
        const payload = { components: [container], flags: MessageFlags.IsComponentsV2 };
        if (!isSlash) payload.allowedMentions = { repliedUser: false, parse: [] };
        const promptMessage = isSlash ? await context.editReply(payload) : await context.reply(payload);
        const collector = promptMessage.createMessageComponentCollector({
            filter: i => i.user.id === author.id && i.customId === 'discover_source',
            time: 60000,
            max: 1
        });
        collector.on('collect', async i => {
            const searchEngine = i.values[0];
            await i.update({
                components: [buildContainer(`Discovering music like **${artistName}** using **${SOURCE_NAMES[searchEngine]}**...`, author.username)],
                flags: MessageFlags.IsComponentsV2
            }).catch(() => {});
            await this.processDiscover(context, artistName, client, searchEngine, promptMessage);
        });
        collector.on('end', collected => {
            if (!collected.size) {
                promptMessage.edit({
                    components: [buildContainer('Source selection timed out. Run the command again to start Discover.', author.username)],
                    flags: MessageFlags.IsComponentsV2
                }).catch(() => {});
            }
        });
    },

    async processDiscover(message, artistName, client, searchEngine = 'ytmsearch', promptMessage = null) {
        const isInteraction = !!message.applicationId;
        const author = isInteraction ? message.user : message.author;
        const channel = message.member.voice.channel;
        const requestedBy = author.username;

        let statusMsg = promptMessage && !isInteraction ? promptMessage : null;
        const reply = async (content) => {
            const payload = {
                components: [buildContainer(`> ${content}`, requestedBy)],
                flags: MessageFlags.IsComponentsV2
            };

            if (isInteraction) {
                return await message.editReply(payload);
            } else {
                payload.allowedMentions = { repliedUser: false, parse: [] };
                if (statusMsg) {
                    return await statusMsg.edit(payload);
                } else {
                    statusMsg = await message.reply(payload);
                    return statusMsg;
                }
            }
        };

        try {
            const lastfm = new LastFM(client);
            await reply(`Searching for **${artistName}**...`);

            const searchResult = await lastfm.searchArtist(artistName);
            if (!searchResult) {
                return await reply(`Could not find any artist named **${artistName}**.`);
            }

            const correctedName = searchResult.name;
            if (correctedName.toLowerCase() !== artistName.toLowerCase()) {
                await reply(`Found artist **${correctedName}**. Searching for similar artists...`);
            } else {
                await reply(`Searching for artists similar to **${correctedName}**...`);
            }

            const similarArtists = await lastfm.getSimilarArtists(correctedName, 10);
            if (similarArtists.length === 0) {
                return await reply(`Could not find any artists similar to **${correctedName}**.`);
            }

            const originalTracks = await lastfm.getTopTracks(correctedName, 5);
            const discoverTracks = [...originalTracks.slice(0, 2)];

            const similarPool = [];
            for (const artist of similarArtists.slice(0, 5)) {
                const tracks = await lastfm.getTopTracks(artist, 2);
                similarPool.push(...tracks);
            }

            for (let i = similarPool.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [similarPool[i], similarPool[j]] = [similarPool[j], similarPool[i]];
            }

            discoverTracks.push(...similarPool.slice(0, 3));

            if (discoverTracks.length === 0) {
                return await reply(`Could not find any tracks to discover.`);
            }

            let player = client.manager.players.get(message.guild.id);
            if (!player) {
                player = await client.manager.createPlayer({
                    guildId: message.guild.id,
                    voiceId: channel.id,
                    textId: message.channel.id,
                    volume: 80,
                    deaf: true,
                });
            }

            let originalQueued = 0;
            let similarQueued = 0;
            await reply(`Resolving tracks similar to **${correctedName}**...`);

            for (const t of originalTracks.slice(0, 3)) {
                const result = await client.manager.search(`${t.author} ${t.title}`, { requester: author, engine: searchEngine });
                if (result && result.tracks.length > 0) {
                    player.queue.add(result.tracks[0]);
                    originalQueued++;
                }
            }

            for (const t of similarPool) {
                if (originalQueued + similarQueued >= 5) break;
                const result = await client.manager.search(`${t.author} ${t.title}`, { requester: author, engine: searchEngine });
                if (result && result.tracks.length > 0) {
                    player.queue.add(result.tracks[0]);
                    similarQueued++;
                }
            }

            player.data?.set("autoplay", true);

            if (originalQueued + similarQueued === 0) {
                return await reply(`Found recommendations but could not resolve them to playable tracks.`);
            }

            if (!player.playing && !player.paused) await player.play();

            const similarNames = similarArtists.slice(0, 2).join(", ");
            const body =
                `> Now discovering music like **${correctedName}**.\n\n` +
                `> **From ${correctedName}:** \`${originalQueued}\` tracks\n` +
                `> **From similar artists** (${similarNames})**:** \`${similarQueued}\` tracks`;

            const container = buildContainer(body, requestedBy);

            if (isInteraction) {
                await message.editReply({ components: [container], flags: MessageFlags.IsComponentsV2 });
            } else {
                if (statusMsg) {
                    await statusMsg.edit({ components: [container], flags: MessageFlags.IsComponentsV2, allowedMentions: { repliedUser: false, parse: [] } });
                } else {
                    await message.reply({ components: [container], flags: MessageFlags.IsComponentsV2, allowedMentions: { repliedUser: false, parse: [] } });
                }
            }

        } catch (err) {
            console.error(err);
            await reply(`An error occurred: \`${err.message}\``);
        }
    }
};
