const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;
const SONGS_PER_PAGE = 10;

function formatDuration(ms) {
    if (!ms || ms === 0 || ms === 'Unknown') return 'Unknown';
    if (typeof ms === 'string' && ms.includes(':')) return ms;

    const duration = parseInt(ms);
    if (isNaN(duration)) return 'Unknown';

    const seconds = Math.floor((duration / 1000) % 60);
    const minutes = Math.floor((duration / (1000 * 60)) % 60);
    const hours = Math.floor(duration / (1000 * 60 * 60));

    if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function buildContainer(songs, page, pages, requestedBy) {
    const start = page * SONGS_PER_PAGE;
    const end = start + SONGS_PER_PAGE;
    const currentSongs = songs.slice(start, end);

    const headerText = pages > 1
        ? `### Favorites\n-# Requested by **${requestedBy}** • Page \`${page + 1}/${pages}\``
        : `### Favorites\n-# Requested by **${requestedBy}**`;

    const header = new TextDisplayBuilder().setContent(headerText);

    const songsBody = currentSongs.map((song, i) => {
        const duration = song.duration || song.length;
        return `> \`${start + i + 1}\` • [${song.title}](${song.url}) — \`${formatDuration(duration)}\``;
    }).join('\n');

    const songsDisplay = new TextDisplayBuilder().setContent(songsBody);

    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header)
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(songsDisplay)
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function buildButtonRow(page, pages, disabled = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('home')
            .setLabel('Home')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(disabled || page === 0),
        new ButtonBuilder()
            .setCustomId('prev')
            .setLabel('Previous')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(disabled || page === 0),
        new ButtonBuilder()
            .setCustomId('next')
            .setLabel('Next')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(disabled || page === pages - 1),
        new ButtonBuilder()
            .setCustomId('close')
            .setLabel('Close')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(disabled)
    );
}

function buildNoticeContainer(body, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Favorites\n-# Requested by **${requestedBy}**`))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

module.exports = {
    name: "showliked",
    category: "Favourite",
    description: "Show your favorite songs",
    args: false,
    usage: "",
    aliases: ["liked", "favorites", "favourites"],
    userPerms: [],
    owner: false,
    player: false,
    inVoiceChannel: false,
    sameVoiceChannel: false,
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
            const songs = client.db.liked.get(userId);
            if (!songs || !songs.length) {
                return message.reply({
                    components: [buildNoticeContainer(`> You don't have any favorite songs yet.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            const pages = Math.ceil(songs.length / SONGS_PER_PAGE);
            let currentPage = 0;

            const components = [buildContainer(songs, currentPage, pages, requestedBy)];
            if (pages > 1) {
                components.push(buildButtonRow(currentPage, pages));
            }

            const msg = await message.reply({
                components,
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });

            if (pages > 1) {
                const collector = msg.createMessageComponentCollector({
                    filter: (i) => i.user.id === message.author.id,
                    time: 60000
                });

                collector.on('collect', async (interaction) => {
                    if (interaction.customId === 'close') {
                        collector.stop();
                        return await interaction.message.delete().catch(() => {});
                    } else if (interaction.customId === 'home') {
                        currentPage = 0;
                    } else if (interaction.customId === 'prev') {
                        currentPage = (currentPage - 1 + pages) % pages;
                    } else if (interaction.customId === 'next') {
                        currentPage = (currentPage + 1) % pages;
                    }

                    await interaction.update({
                        components: [
                            buildContainer(songs, currentPage, pages, interaction.user.username),
                            buildButtonRow(currentPage, pages)
                        ],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { parse: [] }
                    });
                });

                collector.on('end', () => {
                    msg.edit({
                        components: [
                            buildContainer(songs, currentPage, pages, requestedBy),
                            buildButtonRow(currentPage, pages, true)
                        ],
                        flags: MessageFlags.IsComponentsV2
                    }).catch(() => {});
                });
            }

        } catch (err) {
            console.error(err);

            return message.reply({
                components: [buildNoticeContainer(`> An error occurred while fetching your favorites.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }
    }
};
