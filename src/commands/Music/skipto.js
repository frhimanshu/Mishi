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
        .setContent(`### Skip To\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

module.exports = {
    name: "skipto",
    aliases: ["jump"],
    category: "Music",
    description: "Skip to a specific song in the queue",
    args: true,
    usage: "<position>",
    userPrams: [],
    botPrams: ["EMBED_LINKS"],
    dj: true,
    owner: false,
    player: true,
    inVoiceChannel: true,
    sameVoiceChannel: true,

    slashOptions: [
        {
            name: "position",
            description: "Position in queue to skip to",
            type: 4,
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

        const position = interaction.options.getInteger("position");
        const prefix = client.prefix;
        return this.execute(interactionWrapper, [position.toString()], client, prefix);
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

        const position = Number(args[0]);

        if (isNaN(position) || position < 1 || position > player.queue.length) {
            const body =
                `> **Invalid position:** \`${args[0]}\`\n` +
                `> **Valid range:** \`1-${player.queue.length}\``;

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const queueIndex = position - 1;
        const targetSong = player.queue[queueIndex];

        if (!targetSong) {
            return message.reply({
                components: [buildContainer(`> Could not find a song at position \`${position}\`.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const skippedCount = queueIndex;

        if (queueIndex > 0) {
            player.queue.splice(0, queueIndex);
        }

        await player.skip();

        const body =
            `> Skipped to **[${targetSong.title}](${targetSong.uri})**\n` +
            (skippedCount > 0 ? `> Skipped over \`${skippedCount}\` track${skippedCount === 1 ? "" : "s"}.` : ``);

        return message.reply({
            components: [buildContainer(body, requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    },
};
