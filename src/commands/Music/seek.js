const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");
const { convertTime } = require("../../utils/convert.js");
const ms = require("ms");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Seek\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function parseTimeInput(input) {
    if (/^\d+$/.test(input)) {
        return parseInt(input) * 1000;
    } else if (/^\d+:\d+$/.test(input)) {
        const [minutes, seconds] = input.split(':').map(Number);
        return (minutes * 60 + seconds) * 1000;
    } else if (/^\d+:\d+:\d+$/.test(input)) {
        const [hours, minutes, seconds] = input.split(':').map(Number);
        return (hours * 3600 + minutes * 60 + seconds) * 1000;
    }
    return ms(input);
}

module.exports = {
    name: "seek",
    aliases: [],
    category: "Music",
    cooldown: 3,
    description: "Seek the currently playing song",
    args: false,
    usage: "40 || 1:30 || 10s || 1m || 1h to seek",
    userPrams: [],
    botPrams: ["EMBED_LINKS"],
    dj: true,
    owner: false,
    player: true,
    inVoiceChannel: true,
    sameVoiceChannel: true,

    slashOptions: [
        {
            name: "time",
            description: "Time to seek to (e.g. 40, 1:30, 10s, 1m)",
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

        const timeInput = interaction.options.getString("time");
        const prefix = client.prefix;
        return this.execute(interactionWrapper, [timeInput], client, prefix);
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

        if (!args.length) {
            const body =
                `> **Usage:** \`${prefix}seek <time>\`\n` +
                `> **Example:** \`${prefix}seek 1:30\`\n` +
                `> Accepted formats: \`40\`, \`1:30\`, \`10s\`, \`1m\`, \`1h\``;

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const time = parseTimeInput(args[0]);

        if (!time || isNaN(time)) {
            const body = `> Invalid time format. Examples: \`40\`, \`1:30\`, \`10s\`, \`1m\``;

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const position = player.shoukaku.position;
        const duration = player.queue.current.length;
        const song = player.queue.current;

        if (time > duration) {
            const body = `> **Out of bounds**\n> Song duration is \`${convertTime(duration)}\``;

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        await player.shoukaku.seekTo(time);
        const action = time > position ? "Forwarded" : "Rewound";

        const body =
            `> **${action}** to \`${convertTime(time)} / ${convertTime(duration)}\`\n` +
            `> Track: **[${song.title.substring(0, 45)}](${song.uri})**`;

        return message.reply({
            components: [buildContainer(body, requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    },
};
