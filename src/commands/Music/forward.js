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
        .setContent(`### Fast Forward\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

async function safeReply(message, container) {
    const payload = {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { repliedUser: false, parse: [] }
    };
    return message.reply(payload).catch(() => message.channel.send(payload));
}

module.exports = {
    name: "forward",
    aliases: ["ff", "fastforward"],
    category: "Music",
    cooldown: 3,
    description: "Fast forward the current song by specified seconds",
    args: false,
    usage: "[seconds]",
    userPrams: [],
    botPrams: ["EMBED_LINKS"],
    owner: false,
    player: true,
    inVoiceChannel: true,
    slashOptions: [
        {
            name: "seconds",
            description: "Seconds to fast-forward",
            type: 4,
            required: false
        }
    ],

    async slashExecute(interaction, client) {
        const seconds = interaction.options.getInteger("seconds");
        const args = seconds ? [seconds.toString()] : [];
        const interactionWrapper = {
            guildPath: interaction.guild,
            guild: interaction.guild,
            channel: interaction.channel,
            author: interaction.user,
            member: interaction.member,
            createdTimestamp: interaction.createdTimestamp,
            reply: async (options) => {
                if (interaction.deferred) return await interaction.editReply(options);
                if (interaction.replied) return await interaction.followUp(options);
                return await interaction.reply(options);
            },
        };
        const prefix = client.prefix;
        return this.execute(interactionWrapper, args, client, prefix);
    },

    async execute(message, args, client, prefix) {
        const requestedBy = message.author.username;
        const player = client.manager.players.get(message.guild.id);

        if (!player.queue.current) {
            return message.channel.send({
                components: [buildContainer(`> Play a song first.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        }

        const currentTrack = player.queue.current;
        const duration = currentTrack.length;

        let seconds = 10;

        if (args.length > 0) {
            seconds = parseInt(args[0]);

            if (isNaN(seconds) || seconds <= 0) {
                const body =
                    `> **Usage:** \`${prefix}forward [seconds]\`\n` +
                    `> **Example:** \`${prefix}forward 30\` — fast forwards 30 seconds`;

                return safeReply(message, buildContainer(body, requestedBy));
            }
        }

        const currentPosition = player.position;
        const newPosition = currentPosition + (seconds * 1000);

        if (newPosition >= duration) {
            const body =
                `> Cannot fast forward beyond the song duration.\n` +
                `> Skipping to the next song instead...`;

            await safeReply(message, buildContainer(body, requestedBy));

            return player.skip();
        }

        try {
            await player.seek(newPosition);

            const body = `> Fast forwarded \`${seconds}s\` to \`${formatTime(newPosition)}\``;

            return safeReply(message, buildContainer(body, requestedBy));

        } catch (error) {
            console.error("Error fast forwarding:", error);

            return safeReply(message, buildContainer(`> Failed to fast forward the track.`, requestedBy));
        }
    },
};
