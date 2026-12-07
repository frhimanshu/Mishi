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
const Wait = require("util").promisify(setTimeout);

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Volume\n-# Requested by **${requestedBy}**`);
}

function volumeBar(volume, length = 20) {
    const filled = Math.round((volume / 100) * length);
    const empty = Math.max(0, length - filled - 1);
    return "▬".repeat(filled) + "◉" + "─".repeat(empty);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function buildVolumeContainer(volume, requestedBy, withButtons = false, disabled = false) {
    const body = new TextDisplayBuilder()
        .setContent(`> **Current Volume:** \`${volume}%\`\n> \`${volumeBar(volume)}\``);

    const container = new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(body);

    if (withButtons) {
        const buttons = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId("vol_minus")
                .setLabel("-10")
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(disabled || volume <= 0),
            new ButtonBuilder()
                .setCustomId("vol_plus")
                .setLabel("+10")
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(disabled || volume >= 100)
        );

        container.addSeparatorComponents(new SeparatorBuilder());
        container.addActionRowComponents(buttons);
    }

    container
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

    return container;
}

module.exports = {
    name: "volume",
    aliases: ["v", "vol"],
    category: "Music",
    cooldown: 3,
    description: "Change volume of currently playing music",
    args: false,
    usage: "[volume 0-100]",
    userPrams: [],
    botPrams: ["EmbedLinks"],
    dj: true,
    owner: false,
    player: true,
    inVoiceChannel: true,
    sameVoiceChannel: true,

    slashOptions: [
        {
            name: "amount",
            description: "Volume amount (0-100)",
            type: 4,
            required: false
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

        const amount = interaction.options.getInteger("amount");
        const args = amount !== null ? [amount.toString()] : [];
        const prefix = client.prefix;
        return this.execute(interactionWrapper, args, client, prefix);
    },

    async execute(message, args, client, prefix) {
        const requestedBy = message.author.username;
        const player = client.manager.players.get(message.guild.id);

        if (!player.queue.current) {
            return message.reply({
                components: [buildContainer(`> Play a song first.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        if (args.length) {
            const volume = Number(args[0]);

            if (isNaN(volume) || volume < 0 || volume > 100) {
                const body =
                    `> **Usage:** \`${prefix}volume [0-100]\`\n` +
                    `> **Current Volume:** \`${player.volume}%\``;

                return message.reply({
                    components: [buildContainer(body, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            await player.setVolume(volume);
            await Wait(500);

            return message.reply({
                components: [buildVolumeContainer(volume, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const volumeMsg = await message.reply({
            components: [buildVolumeContainer(player.volume, requestedBy, true)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });

        const collector = volumeMsg.createMessageComponentCollector({
            filter: (i) => i.user.id === message.author.id,
            time: 120000,
        });

        collector.on("collect", async (interaction) => {
            try {
                const currentPlayer = client.manager.players.get(message.guild.id);
                if (!currentPlayer) {
                    await interaction.update({
                        components: [buildContainer(`> Player not found.`, interaction.user.username)],
                        flags: MessageFlags.IsComponentsV2
                    });
                    return collector.stop();
                }

                let newVolume = currentPlayer.volume;

                if (interaction.customId === "vol_plus") {
                    newVolume = Math.min(100, currentPlayer.volume + 10);
                } else if (interaction.customId === "vol_minus") {
                    newVolume = Math.max(0, currentPlayer.volume - 10);
                }

                await currentPlayer.setVolume(newVolume);
                await Wait(300);

                await interaction.update({
                    components: [buildVolumeContainer(newVolume, interaction.user.username, true)],
                    flags: MessageFlags.IsComponentsV2
                });

            } catch (error) {
                console.error("Volume control error:", error);

                await interaction.reply({
                    components: [buildContainer(`> An error occurred while adjusting volume.`, interaction.user.username)],
                    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                }).catch(() => { });
            }
        });

        collector.on("end", async () => {
            try {
                const finalPlayer = client.manager.players.get(message.guild.id);
                const finalVolume = finalPlayer ? finalPlayer.volume : 0;

                await volumeMsg.edit({
                    components: [buildVolumeContainer(finalVolume, requestedBy, true, true)],
                    flags: MessageFlags.IsComponentsV2
                }).catch(() => { });
            } catch (error) {
                console.error("Volume collector end error:", error);
            }
        });
    },
};
