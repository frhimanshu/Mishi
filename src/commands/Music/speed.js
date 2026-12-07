const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Playback Speed\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

async function applySpeed(player, speed) {
    const currentPitch = player.data.get("pitch") || 1.0;
    await player.shoukaku.setFilters({ timescale: { speed, pitch: currentPitch, rate: 1.0 } });
    player.data.set("speed", speed);
}

module.exports = {
    name: "speed",
    aliases: ["playback", "tempo"],
    category: "Music",
    cooldown: 3,
    description: "Change the playback speed of the current song",
    args: false,
    usage: "[speed]",
    userPrams: [],
    botPrams: ["EMBED_LINKS"],
    dj: true,
    owner: false,
    player: true,
    inVoiceChannel: true,
    sameVoiceChannel: true,

    slashOptions: [
        {
            name: "speed",
            description: "Playback speed (0.25 - 3.0)",
            type: 10,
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

        const speed = interaction.options.getNumber("speed");
        const args = speed !== null ? [speed.toString()] : [];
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
            }).catch(() =>
                message.channel.send({
                    components: [buildContainer(`> Play a song first.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                })
            );
        }

        const currentSpeed = player.data.get("speed") || 1.0;

        if (args.length === 0) {
            const body =
                `> **Current Speed:** \`${currentSpeed}x\`\n` +
                `> **Range:** \`0.25x - 3.0x\`\n\n` +
                `> Send a message with your desired speed — e.g. \`0.5\`, \`1.5\`, \`2.0\``;

            const promptMsg = await message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });

            const collector = message.channel.createMessageCollector({
                filter: (m) => m.author.id === message.author.id,
                time: 30000,
                max: 1
            });

            collector.on('collect', async (m) => {
                const speedInput = m.content.toLowerCase().replace('x', '').trim();
                const speed = parseFloat(speedInput);

                if (isNaN(speed) || speed < 0.25 || speed > 3) {
                    const errorBody =
                        `> **Invalid speed:** \`${speedInput}\`\n` +
                        `> **Valid range:** \`0.25x - 3.0x\``;

                    return m.reply({
                        components: [buildContainer(errorBody, m.author.username)],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { repliedUser: false, parse: [] }
                    });
                }

                try {
                    await applySpeed(player, speed);

                    await m.reply({
                        components: [buildContainer(`> Playback speed set to \`${speed}x\``, m.author.username)],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { repliedUser: false, parse: [] }
                    });

                    await promptMsg.delete().catch(() => { });
                } catch (error) {
                    console.error("Error setting speed:", error);

                    await m.reply({
                        components: [buildContainer(`> Failed to change the playback speed.`, m.author.username)],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { repliedUser: false, parse: [] }
                    });
                }
            });

            collector.on('end', async (collected, reason) => {
                if (reason === 'time' && collected.size === 0) {
                    await promptMsg.edit({
                        components: [buildContainer(`> Speed change timed out.`, requestedBy)],
                        flags: MessageFlags.IsComponentsV2
                    }).catch(() => { });
                }
            });

            return;
        }

        const speed = parseFloat(args[0]);

        if (isNaN(speed) || speed < 0.25 || speed > 3) {
            const body =
                `> **Invalid speed:** \`${args[0]}\`\n` +
                `> **Usage:** \`${prefix}speed [0.25-3.0]\`\n` +
                `> **Examples:** \`${prefix}speed 0.5\` (slow) | \`${prefix}speed 1.5\` (fast)\n` +
                `> **Current speed:** \`${currentSpeed}x\``;

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            }).catch(() =>
                message.channel.send({
                    components: [buildContainer(body, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                })
            );
        }

        try {
            await applySpeed(player, speed);

            return message.reply({
                components: [buildContainer(`> Playback speed set to \`${speed}x\``, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            }).catch(() =>
                message.channel.send({
                    components: [buildContainer(`> Playback speed set to \`${speed}x\``, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                })
            );
        } catch (error) {
            console.error("Error setting speed:", error);

            return message.reply({
                components: [buildContainer(`> Failed to change the playback speed.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            }).catch(() =>
                message.channel.send({
                    components: [buildContainer(`> Failed to change the playback speed.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                })
            );
        }
    },
};
