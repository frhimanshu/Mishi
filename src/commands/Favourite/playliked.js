const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;
const BATCH_SIZE = 5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Playing Favorites\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function progressBar(current, total, length = 14) {
    const filled = Math.round((current / total) * length);
    return "█".repeat(filled) + "░".repeat(length - filled);
}

module.exports = {
    name: "playliked",
    category: "Favourite",
    description: "Play your favorite songs",
    args: false,
    usage: "",
    aliases: ["Pfav", "Playfav", "Playfavorites , Pliked"],
    userPerms: [],
    owner: false,
    player: false,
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
            if (!message.member.voice.channel) {
                return message.reply({
                    components: [buildContainer(`> You must be in a voice channel.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            const songs = client.db.liked.get(userId);
            if (!songs || !songs.length) {
                return message.reply({
                    components: [buildContainer(`> You don't have any favorite songs to play.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            const { waitForNodeConnection, hasAvailableNodes } = require("../../utils/nodeUtils");

            if (!hasAvailableNodes(client.manager)) {
                return message.reply({
                    components: [buildContainer(`> The music server is currently unavailable. Please try again later.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            let player = client.manager.players.get(message.guild.id);

            if (!player) {
                try {
                    player = await client.manager.createPlayer({
                        guildId: message.guild.id,
                        voiceId: message.member.voice.channel.id,
                        textId: message.channel.id,
                        volume: 80,
                        deaf: true,
                    });
                } catch (createError) {
                    console.error('Failed to create player:', createError);

                    return message.reply({
                        components: [buildContainer(`> Failed to connect to the music server. Please try again later.`, requestedBy)],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { repliedUser: false, parse: [] }
                    });
                }
            } else {
                if (player.voiceId !== message.member.voice.channel.id) {
                    return message.reply({
                        components: [buildContainer(`> You must be in the same voice channel as the bot.`, requestedBy)],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { repliedUser: false, parse: [] }
                    });
                }

                if (player.textId !== message.channel.id) {
                    player.textId = message.channel.id;
                }
            }

            const loadingMsg = await message.reply({
                components: [buildContainer(
                    `> Loading \`${songs.length}\` songs from your favorites...\n` +
                    `\`${progressBar(0, songs.length)}\` \`0/${songs.length}\``,
                    requestedBy
                )],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });

            let loadedCount = 0;
            let errorCount = 0;
            const wasEmpty = player.queue.size === 0;

            for (let i = 0; i < songs.length; i += BATCH_SIZE) {
                const batch = songs.slice(i, i + BATCH_SIZE);

                const batchPromises = batch.map(async (song) => {
                    try {
                        const result = await player.search(song.url || song.title, { requester: message.author });
                        if (result.tracks && result.tracks.length > 0) {
                            const track = result.tracks[0];
                            player.queue.add(track);
                            return { success: true };
                        } else {
                            return { success: false };
                        }
                    } catch (error) {
                        console.error(`Error loading song ${song.url}:`, error);
                        return { success: false };
                    }
                });

                const batchResults = await Promise.all(batchPromises);

                batchResults.forEach(result => {
                    if (result.success) {
                        loadedCount++;
                    } else {
                        errorCount++;
                    }
                });

                if (i + BATCH_SIZE < songs.length) {
                    const done = Math.min(i + BATCH_SIZE, songs.length);

                    await loadingMsg.edit({
                        components: [buildContainer(
                            `> Loading your favorites...\n` +
                            `\`${progressBar(done, songs.length)}\` \`${done}/${songs.length}\``,
                            requestedBy
                        )],
                        flags: MessageFlags.IsComponentsV2
                    });
                }
            }

            if (wasEmpty && loadedCount > 0 && !player.playing && !player.paused) {
                await player.play();
            }

            let statusLine;
            if (player.playing && player.queue.length > loadedCount) {
                statusLine = `> Added to the queue — will play after the current tracks.`;
            } else {
                statusLine = `> Now playing your favorites.`;
            }

            let body =
                `> **Loaded:** \`${loadedCount}\` / \`${songs.length}\` songs\n` +
                (errorCount > 0 ? `> **Failed:** \`${errorCount}\` songs\n` : ``) +
                `\n${statusLine}`;

            await loadingMsg.edit({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2
            });

        } catch (err) {
            console.error(err);

            return message.reply({
                components: [buildContainer(`> An error occurred while playing your favorites.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }
    }
};
