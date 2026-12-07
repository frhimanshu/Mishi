const {
    MessageFlags,
    ContainerBuilder,
    TextDisplayBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    SeparatorBuilder
} = require('discord.js');

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

module.exports = {
    name: 'users',
    description: "Shows the bot's total users and servers",
    category: 'Information',
    aliases: ['botusers'],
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
        const totalServers = client.guilds.cache.size.toLocaleString();
        const totalUsers = client.guilds.cache.reduce((acc, guild) => acc + (guild.memberCount || 0), 0);

        const header = new TextDisplayBuilder()
            .setContent(`### ${client.user.username}'s Users\n-# Requested by **${message.author.username}**`);

        const body = new TextDisplayBuilder()
            .setContent(`> Total of **${totalUsers}** users across **${totalServers}** servers`);

        const section = new SectionBuilder()
            .addTextDisplayComponents(body)
            .setThumbnailAccessory(
                new ThumbnailBuilder().setURL(client.user.displayAvatarURL({ extension: "png", size: 256 }))
            );

        const container = new ContainerBuilder()
            .setAccentColor(PINK)
            .addTextDisplayComponents(header)
            .addSeparatorComponents(new SeparatorBuilder())
            .addSectionComponents(section)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

        return message.reply({
            components: [container],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    }
};