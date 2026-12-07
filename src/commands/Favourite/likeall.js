const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;
const PREVIEW_LIMIT = 5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Favorites\n-# Requested by **${requestedBy}**`);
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
    name: "likeall",
    category: "Favourite",
    description: "Add all songs from the current queue to your favorites",
    args: false,
    usage: "",
    aliases: ["lall", "likequeue"],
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
        const userId = message.author.id;

        try {
            const player = client.manager.getPlayer(message.guild.id);
            if (!player) {
                return message.reply({
                    components: [buildContainer(`> There is no queue to add to favorites.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            const tracks = [player.queue.current, ...player.queue].filter(track => track);
            if (tracks.length === 0) {
                return message.reply({
                    components: [buildContainer(`> There are no songs in the queue.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            let songs = client.db.liked.get(userId);
            if (!songs) songs = [];

            let addedCount = 0;
            let alreadyLikedCount = 0;
            const addedTitles = [];

            const existingUrls = new Set(songs.map(song => song.url));

            for (const track of tracks) {
                if (track.uri && !existingUrls.has(track.uri)) {
                    songs.push({
                        title: track.title,
                        url: track.uri,
                        duration: track.length || track.duration,
                        thumbnail: track.thumbnail,
                        author: track.author
                    });
                    existingUrls.add(track.uri);
                    addedCount++;
                    if (addedTitles.length < PREVIEW_LIMIT) addedTitles.push({ title: track.title, url: track.uri });
                } else if (track.uri && existingUrls.has(track.uri)) {
                    alreadyLikedCount++;
                }
            }

            if (addedCount > 0) {
                client.db.liked.set(userId, songs);
            }

            let body =
                `> **Added:** \`${addedCount}\` songs\n` +
                `> **Already Favorited:** \`${alreadyLikedCount}\` songs\n` +
                `> **Queue Size:** \`${tracks.length}\` songs`;

            if (addedTitles.length > 0) {
                const remaining = addedCount - addedTitles.length;
                body += `\n\n**Newly Added**\n` +
                    addedTitles.map(t => `> • [${t.title}](${t.url})`).join("\n") +
                    (remaining > 0 ? `\n> ...and \`${remaining}\` more` : ``);
            }

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });

        } catch (err) {
            console.error(err);

            return message.reply({
                components: [buildContainer(`> An error occurred while adding songs to favorites.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }
    }
};
