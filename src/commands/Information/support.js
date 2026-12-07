const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    TextDisplayBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

module.exports = {
    name: "support",
    aliases: ["sup"],
    category: "Information",
    description: "Get the support server invite link",
    userPerms: [],
    botPerms: [],
    owner: false,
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

    async execute(message, args, client) {
        const header = new TextDisplayBuilder()
            .setContent(`### Support Server\n-# Requested by **${message.author.username}**`);

        const supportURL = client.config?.links?.support;

        if (!supportURL) {
            const errorBody = new TextDisplayBuilder()
                .setContent(`> The support server link isn't configured yet.`);

            const errorContainer = new ContainerBuilder()
                .setAccentColor(PINK)
                .addTextDisplayComponents(header)
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(errorBody)
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

            return message.reply({
                components: [errorContainer],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const infoBody = new TextDisplayBuilder()
            .setContent(`> Need help, want updates, or just want to hang out?\n> Join the support server below and become part of the community.`);

        const infoSection = new SectionBuilder()
            .addTextDisplayComponents(infoBody)
            .setThumbnailAccessory(
                new ThumbnailBuilder().setURL(client.user.displayAvatarURL({ extension: "png", size: 256 }))
            );

        const supportRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setLabel("Support Server")
                .setStyle(ButtonStyle.Link)
                .setURL(supportURL.trim())
        );

        const container = new ContainerBuilder()
            .setAccentColor(PINK)
            .addTextDisplayComponents(header)
            .addSeparatorComponents(new SeparatorBuilder())
            .addSectionComponents(infoSection)
            .addSeparatorComponents(new SeparatorBuilder())
            .addActionRowComponents(supportRow)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

        return message.reply({
            components: [container],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    },
};