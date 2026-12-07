const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SectionBuilder,
    MessageFlags
} = require('discord.js');
const { convertTime } = require("../../utils/convert.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;
const PER_PAGE = 5;

const SOURCE_NAMES = {
    'ytmsearch': 'YouTube Music',
    'ytsearch': 'YouTube',
    'spsearch': 'Spotify',
    'dzsearch': 'Deezer',
    'jssearch': 'JioSaavn',
    'gnsearch': 'Gaana',
    'scsearch': 'SoundCloud'
};

function getPlatformOptions(client) {
    const platforms = [
        { label: 'YouTube Music', value: 'ytmsearch', emoji: client.emoji?.ytmusic },
        { label: 'YouTube', value: 'ytsearch', emoji: client.emoji?.youtube },
        { label: 'Spotify', value: 'spsearch', emoji: client.emoji?.spotify },
        { label: 'Deezer', value: 'dzsearch', emoji: client.emoji?.deezer },
        { label: 'JioSaavn', value: 'jssearch', emoji: client.emoji?.jiosaavn },
        { label: 'Gaana', value: 'gnsearch', emoji: client.emoji?.gaana },
        { label: 'SoundCloud', value: 'scsearch', emoji: client.emoji?.soundcloud }
    ];

    return platforms.map(({ label, value, emoji }) =>
        emoji ? { label, value, emoji } : { label, value }
    );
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
    name: "similar",
    category: "Music",
    aliases: ["sim", "related"],
    cooldown: 15,
    description: "Get songs similar to currently playing track",
    args: false,
    usage: "",
    userPerms: [],
    botPerms: [],
    owner: false,
    player: true,
    inVoiceChannel: true,
    sameVoiceChannel: true,

    slashOptions: [],

    async slashExecute(interaction, client) {
        return module.exports.runSimilar(interaction, client, true);
    },

    async execute(message, args, client, prefix) {
        return module.exports.runSimilar(message, client, false);
    },

    async runSimilar(context, client, isSlash) {
        const author = isSlash ? context.user : context.author;
        const requestedBy = author.username;
        const guildId = context.guild.id;

        if (isSlash && !context.deferred) await context.deferReply();

        let player = client.manager.players.get(guildId);
        if (!player || !player.queue.current) {
            const options = {
                components: [buildNoticeContainer('Similar Songs', `> No music is currently playing.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2
            };
            return isSlash ? context.editReply(options) : context.reply({ ...options, allowedMentions: { repliedUser: false, parse: [] } });
        }

        const currentTrack = player.queue.current;
        const query = `${currentTrack.title} ${currentTrack.author}`;

        const platformRow = new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
                .setCustomId('choose_platform')
                .setPlaceholder('Choose a platform to search on...')
                .addOptions(getPlatformOptions(client))
        );

        const closeRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('cancel_similar').setLabel('Cancel').setStyle(ButtonStyle.Secondary)
        );

        const platformContainer = new ContainerBuilder().setAccentColor(PINK)
            .addTextDisplayComponents(header('Similar Songs', requestedBy))
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                `> Finding songs similar to **[${currentTrack.title}](${currentTrack.uri})**\n> Choose which platform to search on.`
            ))
            .addSeparatorComponents(new SeparatorBuilder())
            .addActionRowComponents(platformRow)
            .addActionRowComponents(closeRow)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(footer());

        const platformOptions = {
            components: [platformContainer],
            flags: MessageFlags.IsComponentsV2
        };
        if (!isSlash) platformOptions.allowedMentions = { repliedUser: false, parse: [] };

        const responseMsg = isSlash
            ? (context.deferred ? await context.editReply(platformOptions) : await context.reply(platformOptions))
            : await context.reply(platformOptions);

        const platformCollector = responseMsg.createMessageComponentCollector({
            filter: (i) => i.user.id === author.id,
            time: 60000
        });

        let resolved = false;

        platformCollector.on('collect', async (i) => {
            if (i.customId === 'cancel_similar') {
                resolved = true;
                platformCollector.stop();
                return i.message.delete().catch(() => { });
            }

            if (i.customId !== 'choose_platform') return;

            resolved = true;
            platformCollector.stop();

            const searchEngine = i.values[0];
            await i.deferUpdate().catch(() => { });

            await i.editReply({
                components: [buildNoticeContainer('Similar Songs', `> Searching for songs similar to **${currentTrack.title}** on **${SOURCE_NAMES[searchEngine]}**...`, requestedBy)],
                flags: MessageFlags.IsComponentsV2
            }).catch(() => { });

            await runResultsFlow({ client, player, author, requestedBy, isSlash, context, currentTrack, query, searchEngine, responseMsg });
        });

        platformCollector.on('end', () => {
            if (!resolved) {
                responseMsg.edit({
                    components: [buildNoticeContainer('Similar Songs', `> This session has timed out.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2
                }).catch(() => { });
            }
        });
    },
};

async function runResultsFlow({ client, player, author, requestedBy, isSlash, context, currentTrack, query, searchEngine, responseMsg }) {
    const fetchTracks = async (engine) => {
        const res = await player.search(query, { requester: author, engine });
        return res?.tracks || [];
    };

    let tracks = await fetchTracks(searchEngine);
    let page = 0;

    if (tracks.length === 0) {
        return responseMsg.edit({
            components: [buildNoticeContainer('Similar Songs', `> No similar songs found on **${SOURCE_NAMES[searchEngine]}**.`, requestedBy)],
            flags: MessageFlags.IsComponentsV2
        }).catch(() => { });
    }

    const generateContainer = (p, byUser, disabled = false) => {
        const container = new ContainerBuilder().setAccentColor(PINK)
            .addTextDisplayComponents(header('Similar Songs', byUser || requestedBy))
            .addSeparatorComponents(new SeparatorBuilder());

        const start = p * PER_PAGE;
        const currentBatch = tracks.slice(start, start + PER_PAGE);
        const totalPages = Math.max(1, Math.ceil(tracks.length / PER_PAGE));

        currentBatch.forEach((track, i) => {
            const index = start + i + 1;
            const duration = convertTime(track.length || 0);
            const authorName = (track.author || 'Unknown Artist').replace(/\s*-\s*Topic\s*$/i, '').trim();

            const section = new SectionBuilder().addTextDisplayComponents(
                new TextDisplayBuilder().setContent(`> **${index}.** [${track.title.substring(0, 80)}](${track.uri})`),
                new TextDisplayBuilder().setContent(`> ${authorName} • \`${duration}\``)
            );

            section.setButtonAccessory(
                new ButtonBuilder().setCustomId(`add_sim_${index - 1}`).setLabel('Add').setStyle(ButtonStyle.Secondary).setDisabled(disabled)
            );
            container.addSectionComponents(section);
        });

        container.addSeparatorComponents(new SeparatorBuilder());
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `-# Page \`${p + 1}/${totalPages}\` • Based on **${currentTrack.title.substring(0, 30)}** • ${SOURCE_NAMES[searchEngine]}`
        ));
        container.addSeparatorComponents(new SeparatorBuilder());
        container.addTextDisplayComponents(footer());

        return container;
    };

    const generateButtons = (p, disabled = false) => {
        const totalPages = Math.max(1, Math.ceil(tracks.length / PER_PAGE));

        return new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('sim_prev').setLabel('Previous').setStyle(ButtonStyle.Secondary).setDisabled(disabled || p === 0),
            new ButtonBuilder().setCustomId('sim_next').setLabel('Next').setStyle(ButtonStyle.Secondary).setDisabled(disabled || p === totalPages - 1),
            new ButtonBuilder().setCustomId('sim_all').setLabel('Queue All').setStyle(ButtonStyle.Success).setDisabled(disabled || tracks.length === 0),
            new ButtonBuilder().setCustomId('sim_close').setLabel('Close').setStyle(ButtonStyle.Danger).setDisabled(disabled)
        );
    };

    await responseMsg.edit({
        components: [generateContainer(page), generateButtons(page)],
        flags: MessageFlags.IsComponentsV2
    });

    const collector = responseMsg.createMessageComponentCollector({
        filter: (i) => i.user.id === author.id,
        time: 300000
    });

    collector.on('collect', async (i) => {
        const byUser = i.user.username;

        if (i.customId === 'sim_close') {
            collector.stop();
            return i.message.delete().catch(() => { });
        }

        if (i.customId === 'sim_prev') {
            await i.deferUpdate().catch(() => { });
            const total = Math.max(1, Math.ceil(tracks.length / PER_PAGE));
            page = page > 0 ? page - 1 : total - 1;
            await i.editReply({ components: [generateContainer(page, byUser), generateButtons(page)], flags: MessageFlags.IsComponentsV2 });
        } else if (i.customId === 'sim_next') {
            await i.deferUpdate().catch(() => { });
            const total = Math.max(1, Math.ceil(tracks.length / PER_PAGE));
            page = page + 1 < total ? page + 1 : 0;
            await i.editReply({ components: [generateContainer(page, byUser), generateButtons(page)], flags: MessageFlags.IsComponentsV2 });
        } else if (i.customId.startsWith('add_sim_')) {
            await i.deferUpdate().catch(() => { });
            const index = parseInt(i.customId.split('_')[2]);
            const track = tracks[index];
            if (!track) return;
            player.queue.add(track);
            if (!player.playing && !player.paused) await player.play();

            return i.channel.send({
                components: [buildNoticeContainer('Similar Songs', `> Added **[${track.title}](${track.uri})** to the queue.`, byUser)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        } else if (i.customId === 'sim_all') {
            await i.deferUpdate().catch(() => { });
            tracks.forEach(t => player.queue.add(t));
            if (!player.playing && !player.paused) await player.play();

            return i.channel.send({
                components: [buildNoticeContainer('Similar Songs', `> Added all \`${tracks.length}\` similar tracks to the queue.`, byUser)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        }
    });

    collector.on('end', () => {
        responseMsg.edit({
            components: [generateContainer(page, requestedBy, true), generateButtons(page, true)],
            flags: MessageFlags.IsComponentsV2
        }).catch(() => { });
    });
}
