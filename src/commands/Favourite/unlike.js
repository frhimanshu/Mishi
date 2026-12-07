const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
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

    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function header(requestedBy, page, totalPages) {
    const suffix = totalPages > 1 ? ` • Page \`${page + 1}/${totalPages}\`` : ``;
    return new TextDisplayBuilder()
        .setContent(`### Remove Favorites\n-# Requested by **${requestedBy}**${suffix}`);
}

function footer() {
    return new TextDisplayBuilder().setContent(FOOTER_TEXT);
}

function generateContainer(page, favorites, requestedBy) {
    const totalPages = Math.ceil(favorites.length / SONGS_PER_PAGE);
    const start = page * SONGS_PER_PAGE;
    const end = Math.min(start + SONGS_PER_PAGE, favorites.length);
    const pageTracks = favorites.slice(start, end);

    const tracksText = pageTracks.map((track, i) => {
        const position = start + i;
        const duration = track.duration || track.length;
        return `> \`${position + 1}\` • [${track.title}](${track.url}) — \`${formatDuration(duration)}\``;
    }).join('\n');

    const infoBody = new TextDisplayBuilder()
        .setContent(`> **Total Favorites:** \`${favorites.length}\`\n\n${tracksText}`);

    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy, page, totalPages))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(infoBody)
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());
}

function generateSelectMenu(page, favorites) {
    const start = page * SONGS_PER_PAGE;
    const end = Math.min(start + SONGS_PER_PAGE, favorites.length);
    const pageTracks = favorites.slice(start, end);

    const options = pageTracks.map((track, i) => {
        const position = start + i;
        return {
            label: `${position + 1}. ${track.title.substring(0, 90)}`,
            description: `Duration: ${formatDuration(track.duration || track.length)}`,
            value: `unlike_${position}`
        };
    });

    return new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId('select_favorite')
            .setPlaceholder('Select favorites to remove')
            .setMinValues(1)
            .setMaxValues(Math.min(options.length, 10))
            .addOptions(options)
    );
}

function generateButtons(page, favorites, disabled = false) {
    const totalPages = Math.ceil(favorites.length / SONGS_PER_PAGE);
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('clear_favorites')
            .setLabel('Clear All')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(disabled),
        new ButtonBuilder()
            .setCustomId('previous')
            .setLabel('Previous')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(disabled || totalPages <= 1),
        new ButtonBuilder()
            .setCustomId('next')
            .setLabel('Next')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(disabled || totalPages <= 1),
        new ButtonBuilder()
            .setCustomId('close_session')
            .setLabel('Close')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(disabled)
    );
}

function buildNoticeContainer(body, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Remove Favorites\n-# Requested by **${requestedBy}**`))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());
}

module.exports = {
    name: "unlike",
    category: "Favourite",
    description: "Remove songs from your favorites",
    args: false,
    usage: "",
    aliases: ["delfav", "removefav", "unliked", "deleteliked"],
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
        const userId = message.author.id;
        const requestedBy = message.author.username;

        try {
            const favorites = client.db.liked.get(userId);

            if (!favorites || !favorites.length) {
                return message.reply({
                    components: [buildNoticeContainer(`> You don't have any favorite songs.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            let currentPage = 0;

            const components = [
                generateContainer(currentPage, favorites, requestedBy),
                generateSelectMenu(currentPage, favorites),
                generateButtons(currentPage, favorites)
            ];

            const msg = await message.reply({
                components,
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });

            const collector = msg.createMessageComponentCollector({
                filter: (i) => {
                    if (i.user.id === message.author.id) return true;

                    const errorContainer = buildNoticeContainer(
                        `> Only **${message.author.username}** can use this.`,
                        i.user.username
                    );

                    i.reply({
                        components: [errorContainer],
                        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                        allowedMentions: { parse: [] }
                    });
                    return false;
                },
                idle: 60000
            });

            collector.on('collect', async (interaction) => {
                let currentFavs = client.db.liked.get(userId);

                if (!currentFavs || (interaction.customId !== 'clear_favorites' && currentFavs.length === 0)) {
                    const errorContainer = buildNoticeContainer(`> You don't have any favorite songs left.`, interaction.user.username);
                    await interaction.reply({ components: [errorContainer], flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } });
                    collector.stop();
                    return;
                }

                if (interaction.customId === 'select_favorite') {
                    await interaction.deferUpdate();

                    const selectedValues = interaction.values;
                    const positions = selectedValues.map(v => parseInt(v.split('_')[1])).sort((a, b) => b - a);

                    let removedCount = 0;
                    for (const pos of positions) {
                        const track = currentFavs[pos];
                        if (track) {
                            currentFavs.splice(pos, 1);
                            removedCount++;
                        }
                    }

                    client.db.liked.set(userId, currentFavs);

                    const newTotalPages = Math.ceil(currentFavs.length / SONGS_PER_PAGE);
                    if (currentPage >= newTotalPages && newTotalPages > 0) {
                        currentPage = newTotalPages - 1;
                    }

                    if (currentFavs.length === 0) {
                        const emptyContainer = buildNoticeContainer(
                            `> Removed \`${removedCount}\` favorite(s). Your favorites list is now empty.`,
                            interaction.user.username
                        );
                        await msg.edit({ components: [emptyContainer], flags: MessageFlags.IsComponentsV2 });
                        collector.stop();
                    } else {
                        await msg.edit({
                            components: [
                                generateContainer(currentPage, currentFavs, interaction.user.username),
                                generateSelectMenu(currentPage, currentFavs),
                                generateButtons(currentPage, currentFavs)
                            ],
                            flags: MessageFlags.IsComponentsV2
                        });
                    }

                } else if (interaction.customId === 'previous') {
                    await interaction.deferUpdate();
                    const totalPagesNow = Math.ceil(currentFavs.length / SONGS_PER_PAGE);
                    currentPage = currentPage > 0 ? currentPage - 1 : totalPagesNow - 1;

                    await msg.edit({
                        components: [
                            generateContainer(currentPage, currentFavs, interaction.user.username),
                            generateSelectMenu(currentPage, currentFavs),
                            generateButtons(currentPage, currentFavs)
                        ],
                        flags: MessageFlags.IsComponentsV2
                    });

                } else if (interaction.customId === 'next') {
                    await interaction.deferUpdate();
                    const totalPagesNow = Math.ceil(currentFavs.length / SONGS_PER_PAGE);
                    currentPage = currentPage < totalPagesNow - 1 ? currentPage + 1 : 0;

                    await msg.edit({
                        components: [
                            generateContainer(currentPage, currentFavs, interaction.user.username),
                            generateSelectMenu(currentPage, currentFavs),
                            generateButtons(currentPage, currentFavs)
                        ],
                        flags: MessageFlags.IsComponentsV2
                    });

                } else if (interaction.customId === 'clear_favorites') {
                    await interaction.deferUpdate();

                    const favCount = currentFavs.length;
                    client.db.liked.set(userId, []);

                    const successContainer = buildNoticeContainer(
                        `> Cleared all \`${favCount}\` favorites.`,
                        interaction.user.username
                    );

                    await msg.edit({
                        components: [successContainer],
                        flags: MessageFlags.IsComponentsV2
                    });

                    collector.stop();

                } else if (interaction.customId === 'close_session') {
                    await interaction.deferUpdate();
                    collector.stop('manual');
                    await msg.delete().catch(() => {});
                }
            });

            collector.on('end', async (collected, reason) => {
                if (reason === 'idle' || reason === 'time') {
                    const timeoutContainer = buildNoticeContainer(
                        `> This session has timed out. Use the command again if needed.`,
                        requestedBy
                    );

                    await msg.edit({
                        components: [timeoutContainer],
                        flags: MessageFlags.IsComponentsV2
                    }).catch(() => {});
                }
            });

        } catch (err) {
            console.error(err);

            return message.reply({
                components: [buildNoticeContainer(`> An error occurred while removing from favorites.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }
    }
};
