const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    PermissionsBitField,
    MessageFlags
} = require("discord.js");
const { buildIdleContainer } = require("../../utils/panelRenderer");

const PINK = 0xFCE0E5;

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Music Panel\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder()
        .setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

module.exports = {
    name: "panel",
    category: "Config",
    description: "Set up a persistent music request panel in a channel",
    userPerms: ["ManageGuild"],
    usage: "<setup/disable> [channel]",

    slashOptions: [
        {
            name: "setup",
            description: "Set up the music panel in a channel",
            type: 1,
            options: [
                {
                    name: "channel",
                    description: "Channel to create the panel in",
                    type: 7,
                    required: true
                }
            ]
        },
        {
            name: "disable",
            description: "Remove the music panel",
            type: 1
        }
    ],

    async slashExecute(interaction, client) {
        const interactionWrapper = {
            guild: interaction.guild,
            channel: interaction.channel,
            author: interaction.user,
            member: interaction.member,
            mentions: { channels: new Map() },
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

        const subcommand = interaction.options.getSubcommand();
        const args = [subcommand];

        if (subcommand === "setup") {
            const channel = interaction.options.getChannel("channel");
            args.push(channel.id);
        }

        const prefix = client.prefix;
        return this.execute(interactionWrapper, args, client, prefix);
    },

    async execute(message, args, client, prefix) {
        const requestedBy = message.author.username;
        const sub = args[0]?.toLowerCase();

        if (!message.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
            return message.reply({
                components: [buildContainer(`> You need the \`Manage Server\` permission to use this command.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        if (!sub) {
            const body =
                `> **Usage:** \`${prefix}panel <setup/disable> [channel]\`\n\n` +
                `> **\`${prefix}panel setup #channel\`**\n` +
                `> Creates a persistent music control panel.\n\n` +
                `> **\`${prefix}panel disable\`**\n` +
                `> Removes the music panel.`;

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        if (sub === "setup") {
            const existing = client.db.panels.get(message.guild.id);
            if (existing) {
                const oldChannel = client.channels.cache.get(existing.channelId);
                const oldMsg = oldChannel ? await oldChannel.messages.fetch(existing.messageId).catch(() => null) : null;

                if (oldMsg) {
                    return message.reply({
                        components: [buildContainer(`> A music panel already exists in ${oldChannel}.\n> Use \`${prefix}panel disable\` to remove it before creating a new one.`, requestedBy)],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { repliedUser: false, parse: [] }
                    });
                }

                client.db.panels.delete(message.guild.id);
            }

            const channel = message.mentions?.channels?.first() || message.guild.channels.cache.get(args[1]);

            if (!channel) {
                return message.reply({
                    components: [buildContainer(`> Please provide a valid channel mention or channel ID.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            if (!channel.permissionsFor(message.guild.members.me).has([
                PermissionsBitField.Flags.SendMessages,
                PermissionsBitField.Flags.ViewChannel,
                PermissionsBitField.Flags.ManageMessages
            ])) {
                return message.reply({
                    components: [buildContainer(`> I need \`View Channel\`, \`Send Messages\`, and \`Manage Messages\` permissions in ${channel}.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            const sentPanel = await channel.send({
                components: [buildIdleContainer(message.guild)],
                flags: MessageFlags.IsComponentsV2
            });

            client.db.panels.set(message.guild.id, {
                channelId: channel.id,
                messageId: sentPanel.id
            });

            return message.reply({
                components: [buildContainer(`> Music panel created in ${channel}.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        if (sub === "disable") {
            const panel = client.db.panels.get(message.guild.id);

            if (!panel) {
                return message.reply({
                    components: [buildContainer(`> There is no panel set up in this server.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            const ch = client.channels.cache.get(panel.channelId);
            const msg = ch ? await ch.messages.fetch(panel.messageId).catch(() => null) : null;

            if (!msg) {
                client.db.panels.delete(message.guild.id);

                return message.reply({
                    components: [buildContainer(`> The panel message no longer exists in this server, so the saved panel data has been cleared.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            await msg.delete().catch(() => { });
            client.db.panels.delete(message.guild.id);

            return message.reply({
                components: [buildContainer(`> The music panel has been removed.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        return message.reply({
            components: [buildContainer(`> Unknown subcommand. Use \`${prefix}panel\` for usage.`, requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    }
};
