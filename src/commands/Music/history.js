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

function header(requestedBy, page, totalPages) {
    const suffix = totalPages > 1 ? ` • Page \`${page + 1}/${totalPages}\`` : ``;
    return new TextDisplayBuilder()
        .setContent(`### Recently Played\n-# Requested by **${requestedBy}**${suffix}`);
}

function footer() {
    return new TextDisplayBuilder().setContent(FOOTER_TEXT);
}

function createContainer(page, history, requestedBy) {
    const totalPages = Math.ceil(history.length / SONGS_PER_PAGE);
    const start = page * SONGS_PER_PAGE;
    const end = start + SONGS_PER_PAGE;
    const pageHistory = history.slice(start, end);

    const songList = pageHistory.map((track, index) => {
        const position = start + index + 1;
        const title = track.title.length > 40 ? track.title.substring(0, 40) + "..." : track.title;
        return `> \`${position}\` • [${title}](${track.uri})`;
    });

    const listDisplay = new TextDisplayBuilder().setContent(songList.join('\n'));

    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy, page, totalPages))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(listDisplay)
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());
}

function buildButtonRow(disabled = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('home')
            .setLabel('Home')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(disabled),
        new ButtonBuilder()
            .setCustomId('prev')
            .setLabel('Previous')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(disabled),
        new ButtonBuilder()
            .setCustomId('next')
            .setLabel('Next')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(disabled),
        new ButtonBuilder()
            .setCustomId('close')
            .setLabel('Close')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(disabled)
    );
}

function buildNoticeContainer(body, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Recently Played\n-# Requested by **${requestedBy}**`))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());
}

module.exports = {
    name: "history",
    aliases: ["played", "recent"],
    category: "Music",
    cooldown: 3,
    description: "Show the history of recently played songs",
    args: false,
    usage: "",
    userPrams: [],
    botPrams: ["EMBED_LINKS"],
    owner: false,
    player: true,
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
        const player = client.manager.players.get(message.guild.id);

        const history = player.data.get("history") || [];

        if (history.length === 0) {
            const body = `> No songs in history yet.\n> Songs will appear here after they finish playing.`;

            return message.reply({
                components: [buildNoticeContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            }).catch(() =>
                message.channel.send({
                    components: [buildNoticeContainer(body, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                })
            );
        }

        const totalPages = Math.ceil(history.length / SONGS_PER_PAGE);
        let currentPage = 0;

        const components = [createContainer(currentPage, history, requestedBy)];

        if (totalPages > 1) {
            components.push(buildButtonRow());
        }

        const historyMsg = await message.reply({
            components,
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });

        if (totalPages > 1) {
            const collector = historyMsg.createMessageComponentCollector({
                filter: (i) => {
                    if (i.user.id === message.author.id) return true;

                    const errorContainer = buildNoticeContainer(
                        `> Only **${message.author.username}** can use this button.`,
                        i.user.username
                    );

                    i.reply({
                        components: [errorContainer],
                        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                        allowedMentions: { parse: [] }
                    });
                    return false;
                },
                time: 120000,
            });

            collector.on("collect", async (interaction) => {
                if (interaction.customId === 'close') {
                    collector.stop();
                    return await interaction.message.delete().catch(() => { });
                } else if (interaction.customId === 'home') {
                    currentPage = 0;
                } else if (interaction.customId === 'prev') {
                    currentPage = (currentPage - 1 + totalPages) % totalPages;
                } else if (interaction.customId === 'next') {
                    currentPage = (currentPage + 1) % totalPages;
                }

                await interaction.update({
                    components: [
                        createContainer(currentPage, history, interaction.user.username),
                        buildButtonRow()
                    ],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                });
            });

            collector.on("end", async () => {
                historyMsg.edit({
                    components: [
                        createContainer(currentPage, history, requestedBy),
                        buildButtonRow(true)
                    ],
                    flags: MessageFlags.IsComponentsV2
                }).catch(() => { });
            });
        }
    },
};
