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
        .setContent(`### Shuffle\n-# Requested by **${requestedBy}**`);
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
    name: "shuffle",
    category: "Music",
    description: "Shuffle queue",
    cooldown: 3,
    args: false,
    usage: "",
    userPrams: [],
    botPrams: ["EMBED_LINKS"],
    dj: true,
    owner: false,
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
                components: [buildContainer(`> Play a song first.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            }).catch((error) => client.logger.log(error, "error"));
        }

        const queueSize = player.queue.length;

        if (queueSize < 2) {
            return message.reply({
                components: [buildContainer(`> Not enough songs in the queue to shuffle.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            }).catch((error) => client.logger.log(error, "error"));
        }

        await player.queue.shuffle();

        const body = `> Shuffled \`${queueSize}\` songs in the queue.`;

        return message.reply({
            components: [buildContainer(body, requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        }).catch((error) => client.logger.log(error, "error"));
    },
};
