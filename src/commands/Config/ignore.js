const {
    PermissionsBitField,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;
const SUBCOMMANDS = ['add', 'remove', 'list', 'reset'];

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Ignored Channels\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

async function reply(message, container) {
    return message.reply({
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { repliedUser: false, parse: [] }
    });
}

module.exports = {
    name: "ignore",
    aliases: ["ig"],
    category: "Config",
    description: "Manage the list of channels the bot ignores",
    usage: "",
    userPerms: [],
    args: false,
    cooldown: 3,
    slashOptions: [
        {
            name: "action",
            description: "Action to perform (add/remove/list/reset)",
            type: 3,
            required: true,
            choices: [
                { name: "add", value: "add" },
                { name: "remove", value: "remove" },
                { name: "list", value: "list" },
                { name: "reset", value: "reset" }
            ]
        },
        {
            name: "channel",
            description: "Channel to add or remove from ignore list",
            type: 7,
            required: false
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

        if (!message.member.permissions.has(PermissionsBitField.resolve("ManageChannels"))) {
            const container = buildContainer(
                `> You need the \`Manage Channels\` permission to use this command.`,
                requestedBy
            );
            return reply(message, container);
        }

        if (!args[0]) {
            const helpHeading = new TextDisplayBuilder()
                .setContent(`### Ignore Command [${SUBCOMMANDS.length}]`);

            const helpBody = new TextDisplayBuilder()
                .setContent(
                    `> **\`${prefix}ignore add <channel>\`**\n` +
                    `> Adds a channel to the ignore list.\n\n` +
                    `> **\`${prefix}ignore remove <channel>\`**\n` +
                    `> Removes a channel from the ignore list.\n\n` +
                    `> **\`${prefix}ignore list\`**\n` +
                    `> Shows every ignored channel.\n\n` +
                    `> **\`${prefix}ignore reset\`**\n` +
                    `> Clears the entire ignore list.`
                );

            const helpContainer = new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(helpHeading)
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(helpBody)
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(` -# Requested by **${requestedBy}**`))
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

            return reply(message, helpContainer);
        }

        const option = args[0].toLowerCase();

        if (option === "add") {
            const channel = message.mentions.channels.first() || message.guild.channels.cache.get(args[1]);

            if (!channel) {
                return reply(message, buildContainer(`> Please provide a valid channel.`, requestedBy));
            }

            const data = client.db.ignorechannels.get(message.guild.id, channel.id);
            if (data) {
                return reply(message, buildContainer(`> ${channel} is already in the ignore list.`, requestedBy));
            }

            client.db.ignorechannels.add(message.guild.id, channel.id);
            return reply(message, buildContainer(`> Added ${channel} to the ignore list.`, requestedBy));

        } else if (option === "remove") {
            const channel = message.mentions.channels.first() || message.guild.channels.cache.get(args[1]);

            if (!channel) {
                return reply(message, buildContainer(`> Please provide a valid channel.`, requestedBy));
            }

            const data = client.db.ignorechannels.get(message.guild.id, channel.id);
            if (!data) {
                return reply(message, buildContainer(`> ${channel} is not in the ignore list.`, requestedBy));
            }

            client.db.ignorechannels.remove(message.guild.id, channel.id);
            return reply(message, buildContainer(`> Removed ${channel} from the ignore list.`, requestedBy));

        } else if (option === "list") {
            const data = client.db.ignorechannels.getForGuild(message.guild.id);

            if (data.length === 0) {
                return reply(message, buildContainer(`> There are no channels in the ignore list.`, requestedBy));
            }

            const channels = data.map(d => `> • <#${d.channelId}>`).join("\n");
            const body = `**Total Ignored:** \`${data.length}\`\n\n${channels}`;
            return reply(message, buildContainer(body, requestedBy));

        } else if (option === "reset") {
            const data = client.db.ignorechannels.getForGuild(message.guild.id);

            if (data.length === 0) {
                return reply(message, buildContainer(`> There are no channels in the ignore list.`, requestedBy));
            }

            client.db.ignorechannels.deleteForGuild(message.guild.id);
            return reply(message, buildContainer(`> Cleared the ignore list.`, requestedBy));
        }
    },
};
