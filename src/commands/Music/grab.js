const {
    MessageFlags,
    ButtonBuilder,
    ButtonStyle,
    ActionRowBuilder,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SectionBuilder,
    ThumbnailBuilder
} = require("discord.js");
const { convertTime } = require("../../utils/convert.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Grab Song\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function cleanAuthorName(author) {
    if (!author) return 'Unknown';
    return author.replace(/\s*-\s*Topic\s*$/i, '').trim();
}

module.exports = {
    name: "grab",
    aliases: ["save"],
    category: "Music",
    cooldown: 3,
    description: "Grabs and sends you the song that is currently playing.",
    args: false,
    usage: "",
    userPerms: [],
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
            return message.channel.send({
                components: [buildContainer(`> Play a song first.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        }

        const song = player.queue.current;
        const total = song.length;

        message.reply({
            components: [buildContainer(`> Sent the current song info to your DMs.`, requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });

        const urlButton = new ButtonBuilder()
            .setLabel("Song URL")
            .setStyle(ButtonStyle.Link)
            .setURL(song.uri);

        const buttonRow = new ActionRowBuilder().addComponents(urlButton);

        const songHeader = new TextDisplayBuilder()
            .setContent(`### Grabbed Song\n-# Requested by **${requestedBy}**`);

        const infoBody = new TextDisplayBuilder()
            .setContent(
                `> **[${song.title}](${song.uri})**\n` +
                `> **Duration:** \`${convertTime(total)}\`\n` +
                `> **Author:** \`${cleanAuthorName(song.author)}\``
            );

        const infoSection = new SectionBuilder()
            .addTextDisplayComponents(infoBody);

        if (song.thumbnail) {
            infoSection.setThumbnailAccessory(
                new ThumbnailBuilder().setURL(song.thumbnail)
            );
        }

        const dmContainer = new ContainerBuilder().setAccentColor(PINK)
            .addTextDisplayComponents(songHeader)
            .addSeparatorComponents(new SeparatorBuilder())
            .addSectionComponents(infoSection)
            .addSeparatorComponents(new SeparatorBuilder())
            .addActionRowComponents(buttonRow)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

        return message.author
            .send({
                components: [dmContainer],
                flags: MessageFlags.IsComponentsV2
            })
            .catch(() => null);
    },
};
