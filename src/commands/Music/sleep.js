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
        .setContent(`### Sleep Timer\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function parseDuration(input) {
    const match = input.match(/^(\d+)(m|h)$/i);
    if (!match) return null;

    const value = parseInt(match[1]);
    const unit = match[2].toLowerCase();

    if (unit === 'm') return value;
    if (unit === 'h') return value * 60;
    return null;
}

module.exports = {
    name: "sleep",
    aliases: ["sleeptimer", "timer"],
    category: "Music",
    cooldown: 3,
    description: "Set a sleep timer to stop music after a duration",
    args: false,
    usage: "[duration] (e.g., 30m, 1h, 45m)",
    userPrams: [],
    botPrams: ["EmbedLinks"],
    dj: true,
    owner: false,
    player: true,
    inVoiceChannel: true,
    sameVoiceChannel: true,

    slashOptions: [
        {
            name: "duration",
            description: "Duration for the sleep timer (e.g. 30m, 1h) or 'cancel' to stop it",
            type: 3,
            required: true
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

        const input = interaction.options.getString("duration");
        const prefix = client.prefix;
        return this.execute(interactionWrapper, [input], client, prefix);
    },

    async execute(message, args, client, prefix) {
        const requestedBy = message.author.username;
        const player = client.manager.players.get(message.guild.id);

        if (!player.queue.current) {
            return message.reply({
                components: [buildContainer(`> No music is currently playing.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const existingTimer = player.data.get("sleepTimer");

        if (args[0] === "cancel") {
            if (!existingTimer) {
                return message.reply({
                    components: [buildContainer(`> There is no active sleep timer.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            clearTimeout(existingTimer.timeout);
            player.data.delete("sleepTimer");

            return message.reply({
                components: [buildContainer(`> Sleep timer cancelled.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        if (existingTimer) {
            const timeLeft = Math.ceil((existingTimer.endTime - Date.now()) / 1000 / 60);

            const body =
                `> A sleep timer is already active.\n\n` +
                `> **Time left:** \`${timeLeft}m\`\n` +
                `> **Cancel:** \`${prefix}sleep cancel\``;

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        if (!args[0]) {
            const body =
                `> **Usage:** \`${prefix}sleep [duration]\`\n` +
                `> **Examples:** \`${prefix}sleep 30m\`, \`${prefix}sleep 1h\`\n` +
                `> **Cancel:** \`${prefix}sleep cancel\``;

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const duration = parseDuration(args[0]);

        if (!duration || duration < 1 || duration > 180) {
            const body =
                `> **Invalid duration:** \`${args[0]}\`\n` +
                `> Use \`30m\`, \`1h\`, \`45m\` (1-180 min)`;

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const endTime = Date.now() + (duration * 60 * 1000);

        const body =
            `> **Duration:** \`${duration}m\`\n` +
            `> **Ends:** <t:${Math.floor(endTime / 1000)}:t>\n` +
            `> **Action:** Disconnect from voice channel`;

        await message.reply({
            components: [buildContainer(body, requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });

        const timeout = setTimeout(async () => {
            try {
                const guild = client.guilds.cache.get(message.guild.id);
                const member = guild?.members.cache.get(message.author.id);

                if (member && member.voice.channel) {
                    await member.voice.disconnect("Sleep timer ended");

                    const textChannel = client.channels.cache.get(player.textId);
                    if (textChannel) {
                        textChannel.send({
                            components: [buildContainer(`> Timer ended — **${message.author.username}** was disconnected.`, requestedBy)],
                            flags: MessageFlags.IsComponentsV2,
                            allowedMentions: { parse: [] }
                        }).catch(() => null);
                    }
                }
            } catch (error) {
                console.error("Sleep timer error:", error);
            }

            player.data.delete("sleepTimer");
        }, duration * 60 * 1000);

        player.data.set("sleepTimer", {
            timeout,
            endTime,
            startedBy: message.author.id
        });
    },
};
