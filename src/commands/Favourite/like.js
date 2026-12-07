const {
    ContainerBuilder,
    TextDisplayBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Favorites\n-# Requested by **${requestedBy}**`);
}

function formatDuration(ms) {
    if (!ms || isNaN(ms)) return "Live";
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function buildNoticeContainer(body, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function buildSongContainer(statusLine, song, requestedBy) {
    const duration = formatDuration(song.length || song.duration);

    const body = new TextDisplayBuilder()
        .setContent(
            `${statusLine}\n\n` +
            `> **[${song.title}](${song.uri})**\n` +
            `> by ${song.author} • \`${duration}\``
        );

    const container = new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder());

    if (song.thumbnail) {
        const section = new SectionBuilder()
            .addTextDisplayComponents(body)
            .setThumbnailAccessory(new ThumbnailBuilder().setURL(song.thumbnail));

        container.addSectionComponents(section);
    } else {
        container.addTextDisplayComponents(body);
    }

    container
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

    return container;
}

module.exports = {
    name: "like",
    category: "Favourite",
    description: "Add current song to your favorites",
    args: false,
    usage: "",
    aliases: ["fav", "favourite", "favorite"],
    userPerms: [],
    owner: false,
    player: true,
    inVoiceChannel: true,
    sameVoiceChannel: true,
    slashOptions: [],

    async slashExecute(interaction, client) {
        const interactionWrapper = {
            guild: interaction.guild,
            channel: interaction.channel,
            author: interaction.user,
            member: interaction.member,
            createdTimestamp: interaction.createdTimestamp,
            reply: async (options) => {
                if (interaction.deferred) {
                    return await interaction.editReply(options);
                } else if (interaction.replied) {
                    return await interaction.followUp(options);
                } else {
                    return await interaction.reply(options);
                }
            },
        };

        const args = [];
        if (interaction.options) {
            const options = interaction.options.data;
            for (const option of options) {
                if (option.value !== undefined) {
                    args.push(option.value.toString());
                }
            }
        }

        const prefix = client.prefix;
        return this.execute(interactionWrapper, args, client, prefix);
    },

    async execute(message, args, client, prefix) {
        const requestedBy = message.author.username;
        const player = client.manager.players.get(message.guild.id);

        if (!player.queue.current) {
            const container = buildNoticeContainer(`> Nothing is playing right now.`, requestedBy);

            return message.reply({
                components: [container],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const song = player.queue.current;
        const userId = message.author.id;

        try {
            let songs = client.db.liked.get(userId) || [];

            const songExists = songs.find(s => s.url === song.uri);
            if (songExists) {
                const container = buildSongContainer(
                    `> This song is already in your favorites.`,
                    song,
                    requestedBy
                );

                return message.reply({
                    components: [container],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            songs.push({
                title: song.title,
                url: song.uri,
                duration: song.length || song.duration,
                thumbnail: song.thumbnail,
                author: song.author
            });

            client.db.liked.set(userId, songs);

            const container = buildSongContainer(
                `> Added to your favorites.`,
                song,
                requestedBy
            );

            return message.reply({
                components: [container],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });

        } catch (err) {
            console.error(err);

            const container = buildNoticeContainer(`> An error occurred while saving to favorites.`, requestedBy);

            return message.reply({
                components: [container],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }
    }
};
