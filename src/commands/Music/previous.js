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
        .setContent(`### Previous Track\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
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
    name: "previous",
    aliases: ["back", "prev"],
    category: "Music",
    cooldown: 3,
    description: "Play the previous song from history",
    args: false,
    usage: "",
    userPrams: [],
    botPrams: ["EMBED_LINKS"],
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

        let history = player.data.get("history") || [];

        if (history.length === 0) {
            return safeReply(message, buildContainer(`> There are no previous songs in history.`, requestedBy));
        }

        try {
            const previousTrackData = history[history.length - 1];

            const searchResult = await player.search(previousTrackData.uri || previousTrackData.title, {
                requester: message.author
            });

            if (!searchResult?.tracks?.length) {
                return safeReply(message, buildContainer(`> Could not find the previous track.`, requestedBy));
            }

            const previousTrack = searchResult.tracks[0];

            history.pop();
            player.data.set("history", history);

            player.queue.unshift(previousTrack);
            player.data.set("autoplayAdded", false);

            await player.skip();

            const body = `> Now playing **[${previousTrack.title}](${previousTrack.uri})**`;

            return safeReply(message, buildContainer(body, requestedBy));

        } catch (error) {
            console.error("Error playing previous track:", error);

            return safeReply(message, buildContainer(`> Failed to play the previous track.`, requestedBy));
        }
    },
};
