const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    MessageFlags
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function loopLabel(mode) {
    return mode === "none" ? "Disabled" : mode === "track" ? "Track Loop" : "Queue Loop";
}

function header(title, requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### ${title}\n-# Requested by **${requestedBy}**`);
}

function footer() {
    return new TextDisplayBuilder().setContent(FOOTER_TEXT);
}

function buildNoticeContainer(body, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header("Loop", requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());
}

module.exports = {
    name: "loop",
    aliases: ["loop"],
    category: "Music",
    cooldown: 3,
    description: "Toggle music loop",
    botPrams: ["EmbedLinks"],
    player: true,
    inVoiceChannel: true,
    sameVoiceChannel: true,
    slashOptions: [
        {
            name: "enable",
            description: "Enable music loop",
            type: 1,
            options: [
                {
                    name: "mode",
                    description: "Select loop mode",
                    type: 3,
                    required: true,
                    choices: [
                        { name: "Track", value: "track" },
                        { name: "Queue", value: "queue" }
                    ]
                }
            ]
        },
        {
            name: "disable",
            description: "Disable music loop",
            type: 1
        }
    ],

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

        const subcommand = interaction.options.getSubcommand();
        const mode = interaction.options.getString("mode");
        const args = [subcommand];
        if (mode) args.push(mode);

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

        const currentLoop = player.loop || "none";

        const createStep1Container = (byUser) => {
            const body = new TextDisplayBuilder()
                .setContent(`> **Current Mode:** \`${loopLabel(currentLoop)}\``);

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('loop_enable_prompt')
                    .setLabel('Enable')
                    .setStyle(ButtonStyle.Success)
                    .setDisabled(currentLoop !== 'none'),
                new ButtonBuilder()
                    .setCustomId('loop_off')
                    .setLabel('Disable')
                    .setStyle(ButtonStyle.Danger)
                    .setDisabled(currentLoop === 'none')
            );

            return new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(header("Loop Settings", byUser))
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(body)
                .addSeparatorComponents(new SeparatorBuilder())
                .addActionRowComponents(row)
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(footer());
        };

        const createStep2Container = (byUser) => {
            const body = new TextDisplayBuilder()
                .setContent(`> Choose whether to loop the current track or the entire queue.`);

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('loop_track')
                    .setLabel('Track')
                    .setStyle(ButtonStyle.Secondary),
                new ButtonBuilder()
                    .setCustomId('loop_queue')
                    .setLabel('Queue')
                    .setStyle(ButtonStyle.Secondary),
                new ButtonBuilder()
                    .setCustomId('loop_back')
                    .setLabel('Back')
                    .setStyle(ButtonStyle.Secondary)
            );

            return new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(header("Select Loop Mode", byUser))
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(body)
                .addSeparatorComponents(new SeparatorBuilder())
                .addActionRowComponents(row)
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(footer());
        };

        const createFinalContainer = (mode, byUser) => {
            const body = new TextDisplayBuilder()
                .setContent(`> Loop mode has been set to \`${loopLabel(mode)}\``);

            return new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(header("Loop Updated", byUser))
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(body)
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(footer());
        };

        if (args[0]) {
            const action = args[0].toLowerCase();
            if (action === "disable" || action === "off") {
                player.setLoop("none");
                return message.reply({
                    components: [createFinalContainer("none", requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            } else if (action === "enable") {
                const mode = args[1]?.toLowerCase();
                if (mode === "track" || mode === "queue") {
                    player.setLoop(mode);
                    return message.reply({
                        components: [createFinalContainer(mode, requestedBy)],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { repliedUser: false, parse: [] }
                    });
                }
                const msg = await message.reply({
                    components: [createStep2Container(requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
                return handleCollector(msg);
            }
        }

        const msg = await message.reply({
            components: [createStep1Container(requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });

        async function handleCollector(m) {
            const collector = m.createMessageComponentCollector({
                filter: (i) => {
                    if (i.user.id === message.author.id) return true;
                    i.reply({
                        components: [buildNoticeContainer(`> Only **${message.author.username}** can use these buttons.`, i.user.username)],
                        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                        allowedMentions: { parse: [] }
                    });
                    return false;
                },
                time: 60000
            });

            collector.on('collect', async (interaction) => {
                const byUser = interaction.user.username;

                if (interaction.customId === 'loop_enable_prompt') {
                    await interaction.update({ components: [createStep2Container(byUser)], flags: MessageFlags.IsComponentsV2 });
                } else if (interaction.customId === 'loop_back') {
                    await interaction.update({ components: [createStep1Container(byUser)], flags: MessageFlags.IsComponentsV2 });
                } else if (interaction.customId === 'loop_off') {
                    player.setLoop('none');
                    await interaction.update({ components: [createFinalContainer('none', byUser)], flags: MessageFlags.IsComponentsV2 });
                    collector.stop();
                } else if (interaction.customId === 'loop_track') {
                    player.setLoop('track');
                    await interaction.update({ components: [createFinalContainer('track', byUser)], flags: MessageFlags.IsComponentsV2 });
                    collector.stop();
                } else if (interaction.customId === 'loop_queue') {
                    player.setLoop('queue');
                    await interaction.update({ components: [createFinalContainer('queue', byUser)], flags: MessageFlags.IsComponentsV2 });
                    collector.stop();
                }
            });

            collector.on('end', (collected, reason) => {
                if (reason === 'time' && collected.size === 0) {
                    m.edit({
                        components: [buildNoticeContainer(`> This menu has timed out.`, requestedBy)],
                        flags: MessageFlags.IsComponentsV2
                    }).catch(() => { });
                }
            });
        }

        if (!args[0]) {
            handleCollector(msg);
        }
    },
};
