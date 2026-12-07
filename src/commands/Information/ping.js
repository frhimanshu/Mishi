const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require('discord.js');

const FOOTER_TEXT = `-# Powered by **[DeskHost](https://deskhost.fun/)**`;
const PINK = 0xFCE0E5;

module.exports = {
    name: 'ping',
    aliases: ['latency', 'pong'],
    description: "Displays the bot's websocket latency.",
    category: 'Information',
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
                }

                if (interaction.replied) {
                    return await interaction.followUp(options);
                }

                return await interaction.reply(options);
            }
        };

        const args = [];

        if (interaction.options) {
            for (const option of interaction.options.data) {
                if (option.value !== undefined) {
                    args.push(option.value.toString());
                }
            }
        }

        return this.execute(
            interactionWrapper,
            args,
            client,
            client.prefix
        );
    },

    async execute(message, args, client) {
        const username =
            message.author.displayName ||
            message.author.username;

        const latency = client.ws.ping;

        const container = new ContainerBuilder()
            .setAccentColor(PINK)
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `**${username}:** pong — **${latency}ms**`
                )
            )
            .addSeparatorComponents(
                new SeparatorBuilder()
            )
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    FOOTER_TEXT
                )
            );

        return await message.reply({
            components: [container],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: {
                repliedUser: false,
                parse: []
            }
        });
    }
};