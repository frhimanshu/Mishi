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

const FOOTER_TEXT = `-# Powered By [DeskHost](https://discord.gg/WVjdbtSvYB)`;
const PINK = 0xFCE0E5;

module.exports = {
    name: "invite",
    category: "Information",
    description: "Get the bot's invite link",
    aliases: ["inv"],
    cooldown: 5,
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
        const serverCount = client.guilds.cache.size;
        const userCount = client.guilds.cache.reduce((acc, guild) => acc + (guild.memberCount || 0), 0);

        const header = new TextDisplayBuilder()
            .setContent(`### Invite __${client.user.username}__\n-# Requested by **${message.author.username}**`);

        const infoBody = new TextDisplayBuilder()
            .setContent(
                `> Bring ${client.user.username} into your server for best music experience.\n` +
                `> **Servers:** \`${serverCount}\`  •  **Users:** \`${userCount}\``
            );

        const infoSection = new SectionBuilder()
            .addTextDisplayComponents(infoBody)
            .setThumbnailAccessory(
                new ThumbnailBuilder().setURL(client.user.displayAvatarURL({ extension: "png", size: 256 }))
            );

        const inviteButton = new ButtonBuilder()
            .setLabel("Add to Server")
            .setStyle(ButtonStyle.Link)
            .setURL(`https://discord.com/api/oauth2/authorize?client_id=${client.user.id}&permissions=8&scope=bot%20applications.commands`);

        const buttonRow = new ActionRowBuilder().addComponents(inviteButton);

        if (client.config?.supportServer) {
            buttonRow.addComponents(
                new ButtonBuilder()
                    .setLabel("Support Server")
                    .setStyle(ButtonStyle.Link)
                    .setURL(client.config.supportServer)
            );
        }

        const container = new ContainerBuilder()
            .setAccentColor(PINK)
            .addTextDisplayComponents(header)
            .addSeparatorComponents(new SeparatorBuilder())
            .addSectionComponents(infoSection)
            .addSeparatorComponents(new SeparatorBuilder())
            .addActionRowComponents(buttonRow)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

        return message.reply({
            components: [container],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    }
};