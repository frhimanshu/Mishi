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
const { convertTime } = require("../../utils/convert.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;
const SONGS_PER_PAGE = 5;

function header(requestedBy, page, totalPages) {
    const suffix = totalPages > 1 ? ` • Page \`${page + 1}/${totalPages}\`` : ``;
    return new TextDisplayBuilder()
        .setContent(`### Remove Tracks\n-# Requested by **${requestedBy}**${suffix}`);
}

function footer() {
    return new TextDisplayBuilder().setContent(FOOTER_TEXT);
}

function buildNoticeContainer(body, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Remove Tracks\n-# Requested by **${requestedBy}**`))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());
}

function generateContainer(page, queue, requestedBy) {
    const totalPages = Math.max(1, Math.ceil(queue.length / SONGS_PER_PAGE));
    const start = page * SONGS_PER_PAGE;
    const end = Math.min(start + SONGS_PER_PAGE, queue.length);
    const pageTracks = queue.slice(start, end);

    const tracksText = pageTracks.map((track, i) => {
        const position = start + i;
        return `> \`${position + 1}\` • [${track.title}](${track.uri}) — \`${convertTime(track.length)}\``;
    }).join("\n");

    const infoBody = new TextDisplayBuilder()
        .setContent(`> **Total Tracks:** \`${queue.length}\`\n\n${tracksText}`);

    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy, page, totalPages))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(infoBody)
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());
}

function generateSelectMenu(page, queue) {
    const start = page * SONGS_PER_PAGE;
    const end = Math.min(start + SONGS_PER_PAGE, queue.length);
    const pageTracks = queue.slice(start, end);

    const options = pageTracks.map((track, i) => {
        const position = start + i;
        return {
            label: `${position + 1}. ${track.title.substring(0, 90)}`,
            description: `Duration: ${convertTime(track.length)}`,
            value: `remove_${position}`
        };
    });

    return new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId("select_track")
            .setPlaceholder("Select tracks to remove")
            .setMinValues(1)
            .setMaxValues(options.length)
            .addOptions(options)
    );
}

function generateButtons(page, queue, disabled = false) {
    const totalPages = Math.max(1, Math.ceil(queue.length / SONGS_PER_PAGE));
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("clear_queue").setLabel("Clear Queue").setStyle(ButtonStyle.Danger).setDisabled(disabled),
        new ButtonBuilder().setCustomId("previous").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(disabled || totalPages <= 1),
        new ButtonBuilder().setCustomId("next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(disabled || totalPages <= 1),
        new ButtonBuilder().setCustomId("close_session").setLabel("Close").setStyle(ButtonStyle.Secondary).setDisabled(disabled)
    );
}

module.exports = {
    name: "remove",
    aliases: ["rm"],
    category: "Music",
    cooldown: 3,
    description: "Remove tracks from the queue",
    args: false,
    usage: "[track number]",
    userPrams: [],
    botPrams: ["EMBED_LINKS"],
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
            return message.reply({
                components: [buildNoticeContainer(`> Play a song first.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        if (args[0]) {
            const position = Number(args[0]) - 1;

            if (isNaN(position) || position < 0 || position >= player.queue.length) {
                const body =
                    `> **Invalid position:** \`${args[0]}\`\n` +
                    `> **Total songs in queue:** \`${player.queue.length}\``;

                return message.reply({
                    components: [buildNoticeContainer(body, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            const song = player.queue[position];
            player.queue.splice(position, 1);

            return message.reply({
                components: [buildNoticeContainer(`> Removed **[${song.title}](${song.uri})**`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const queue = player.queue;

        if (queue.length === 0) {
            return message.reply({
                components: [buildNoticeContainer(`> The queue is empty.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        let currentPage = 0;

        const components = [
            generateContainer(currentPage, player.queue, requestedBy),
            generateSelectMenu(currentPage, player.queue),
            generateButtons(currentPage, player.queue)
        ];

        const msg = await message.reply({
            components,
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });

        const collector = msg.createMessageComponentCollector({
            filter: (i) => {
                if (i.user.id === message.author.id) return true;

                i.reply({
                    components: [buildNoticeContainer(`> Only **${message.author.username}** can use this.`, i.user.username)],
                    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                });
                return false;
            },
            idle: 60000
        });

        collector.on("collect", async (interaction) => {
            if (player.queue.length === 0 && interaction.customId !== "clear_queue") {
                await interaction.reply({
                    components: [buildNoticeContainer(`> The queue is now empty.`, interaction.user.username)],
                    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                });
                collector.stop();
                return;
            }

            const byUser = interaction.user.username;

            if (interaction.customId === "select_track") {
                await interaction.deferUpdate();

                const positions = interaction.values.map(v => parseInt(v.split("_")[1])).sort((a, b) => b - a);

                let removedCount = 0;
                for (const pos of positions) {
                    if (player.queue[pos]) {
                        player.queue.splice(pos, 1);
                        removedCount++;
                    }
                }

                const newTotalPages = Math.max(1, Math.ceil(player.queue.length / SONGS_PER_PAGE));
                if (currentPage >= newTotalPages) currentPage = newTotalPages - 1;

                if (player.queue.length === 0) {
                    await msg.edit({
                        components: [buildNoticeContainer(`> Removed \`${removedCount}\` track(s). The queue is now empty.`, byUser)],
                        flags: MessageFlags.IsComponentsV2
                    });
                    collector.stop();
                } else {
                    await msg.edit({
                        components: [
                            generateContainer(currentPage, player.queue, byUser),
                            generateSelectMenu(currentPage, player.queue),
                            generateButtons(currentPage, player.queue)
                        ],
                        flags: MessageFlags.IsComponentsV2
                    });
                }

            } else if (interaction.customId === "previous") {
                await interaction.deferUpdate();
                const totalPagesNow = Math.max(1, Math.ceil(player.queue.length / SONGS_PER_PAGE));
                currentPage = currentPage > 0 ? currentPage - 1 : totalPagesNow - 1;

                await msg.edit({
                    components: [
                        generateContainer(currentPage, player.queue, byUser),
                        generateSelectMenu(currentPage, player.queue),
                        generateButtons(currentPage, player.queue)
                    ],
                    flags: MessageFlags.IsComponentsV2
                });

            } else if (interaction.customId === "next") {
                await interaction.deferUpdate();
                const totalPagesNow = Math.max(1, Math.ceil(player.queue.length / SONGS_PER_PAGE));
                currentPage = currentPage < totalPagesNow - 1 ? currentPage + 1 : 0;

                await msg.edit({
                    components: [
                        generateContainer(currentPage, player.queue, byUser),
                        generateSelectMenu(currentPage, player.queue),
                        generateButtons(currentPage, player.queue)
                    ],
                    flags: MessageFlags.IsComponentsV2
                });

            } else if (interaction.customId === "clear_queue") {
                await interaction.deferUpdate();

                const queueSize = player.queue.length;
                player.queue.clear();

                await msg.edit({
                    components: [buildNoticeContainer(`> Cleared \`${queueSize}\` tracks from the queue.`, byUser)],
                    flags: MessageFlags.IsComponentsV2
                });

                collector.stop();

            } else if (interaction.customId === "close_session") {
                await interaction.deferUpdate();
                collector.stop("manual");
                await msg.delete().catch(() => { });
            }
        });

        collector.on("end", async (collected, reason) => {
            if (reason === "idle" || reason === "time") {
                await msg.edit({
                    components: [buildNoticeContainer(`> Session timed out. Use the command again if needed.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2
                }).catch(() => { });
            }
        });
    },
};
