const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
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
        .setContent(`### Music Queue\n-# Requested by **${requestedBy}**${suffix}`);
}

function footer() {
    return new TextDisplayBuilder().setContent(FOOTER_TEXT);
}

function buildNoticeContainer(body, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Music Queue\n-# Requested by **${requestedBy}**`))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());
}

function buildButtonRow(disabled = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("home").setLabel("Home").setStyle(ButtonStyle.Secondary).setDisabled(disabled),
        new ButtonBuilder().setCustomId("previous").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(disabled),
        new ButtonBuilder().setCustomId("next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(disabled),
        new ButtonBuilder().setCustomId("close").setLabel("Close").setStyle(ButtonStyle.Danger).setDisabled(disabled)
    );
}

module.exports = {
    name: "queue",
    aliases: ["q"],
    category: "Music",
    description: "Show the server queue",
    args: false,
    usage: "",
    userPerms: [],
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

        if (!player.queue.current) {
            return message.reply({
                components: [buildNoticeContainer(`> Nothing is playing right now.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const queue = player.queue;
        const totalPages = Math.max(1, Math.ceil(queue.length / SONGS_PER_PAGE));
        let page = 0;

        const current = queue.current;

        let totalDuration = current.length || 0;
        for (const track of queue) {
            if (track) totalDuration += (track.length || 0);
        }

        const generateContainer = (p) => {
            const start = p * SONGS_PER_PAGE;
            const queueList = queue.slice(start, start + SONGS_PER_PAGE);

            const nowPlayingBody = new TextDisplayBuilder()
                .setContent(`> **Now Playing**\n> **[${current.title}](${current.uri})** • \`${convertTime(current.length || 0)}\``);

            const container = new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(header(requestedBy, p, totalPages))
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(nowPlayingBody);

            if (queueList.length > 0) {
                const queueText = queueList.map((track, i) =>
                    `> \`${start + i + 1}\` • [${track.title}](${track.uri}) — \`${convertTime(track.length)}\``
                ).join("\n");

                container
                    .addSeparatorComponents(new SeparatorBuilder())
                    .addTextDisplayComponents(new TextDisplayBuilder().setContent(queueText));
            }

            container
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(
                    `-# ${queue.length} song${queue.length === 1 ? "" : "s"} in queue • Total length \`${convertTime(totalDuration)}\``
                ));

            return container;
        };

        const components = [generateContainer(page)];
        if (queue.length > SONGS_PER_PAGE) {
            components.push(buildButtonRow());
        }

        const queueMsg = await message.reply({
            components,
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });

        if (queue.length > SONGS_PER_PAGE) {
            const collector = queueMsg.createMessageComponentCollector({
                filter: (b) => {
                    if (b.user.id === message.author.id) return true;

                    b.reply({
                        components: [buildNoticeContainer(`> Only **${message.author.username}** can use these buttons.`, b.user.username)],
                        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                        allowedMentions: { parse: [] }
                    });
                    return false;
                },
                idle: 20000
            });

            collector.on("collect", async (button) => {
                if (!button.deferred) await button.deferUpdate().catch(() => { });

                if (button.customId === "previous") {
                    page = page > 0 ? page - 1 : totalPages - 1;
                } else if (button.customId === "home") {
                    page = 0;
                } else if (button.customId === "next") {
                    page = page + 1 < totalPages ? page + 1 : 0;
                } else if (button.customId === "close") {
                    collector.stop();
                    return await queueMsg.delete().catch(() => { });
                }

                await queueMsg.edit({
                    components: [generateContainer(page), buildButtonRow()],
                    flags: MessageFlags.IsComponentsV2
                }).catch(() => { });
            });

            collector.on("end", () => {
                queueMsg.edit({
                    components: [generateContainer(page), buildButtonRow(true)],
                    flags: MessageFlags.IsComponentsV2
                }).catch(() => { });
            });
        }
    }
};
