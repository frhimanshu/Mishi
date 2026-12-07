const {
    ContainerBuilder,
    TextDisplayBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Resume\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function buildTrackContainer(bodyContent, track, requestedBy) {
    const textComponent = new TextDisplayBuilder().setContent(bodyContent);
    const thumbnail = track?.thumbnail || track?.artworkUrl;

    const container = new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder());

    if (thumbnail) {
        const section = new SectionBuilder()
            .addTextDisplayComponents(textComponent)
            .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnail));
        container.addSectionComponents(section);
    } else {
        container.addTextDisplayComponents(textComponent);
    }

    container
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

    return container;
}

module.exports = {
    name: "resume",
    aliases: ["r"],
    category: "Music",
    cooldown: 3,
    description: "Resume currently playing music",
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
        const song = player.queue.current;

        if (!song) {
            return message.reply({
                components: [buildContainer(`> Play a song first.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        if (!player.shoukaku.paused) {
            return message.reply({
                components: [buildContainer(`> The player is already **resumed**.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        await player.pause(false);

        const { updateNowPlayingButtons } = require("../../events/Players/playerStart");
        await updateNowPlayingButtons(client, player, false);

        const body = `> Resumed **[${song.title}](${song.uri})**`;

        return message.reply({
            components: [buildTrackContainer(body, song, requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    },
};
