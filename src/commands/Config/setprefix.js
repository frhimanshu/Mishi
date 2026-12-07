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
        .setContent(`### Server Prefix\n-# Requested by **${requestedBy}**`);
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
    name: "setprefix",
    category: "Config",
    description: "Sets a custom prefix.",
    args: false,
    usage: "",
    aliases: ["prefix"],
    botPrams: ["EMBED_LINKS"],
    userPerms: ["ManageGuild"],
    owner: false,
    cooldown: 3,
    slashOptions: [
        {
            name: "setprefix",
            description: "Set new prefix [max 3 characters]",
            type: 3,
            required: true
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
        const newPrefix = args.join(" ");

        const currentPrefixData = client.db.prefixes.get(message.guild.id);
        const currentPrefix = currentPrefixData?.prefix || client.prefix;

        if (!newPrefix) {
            const body =
                `> **Current Prefix:** \`${currentPrefix}\`\n\n` +
                `> **Usage:** \`${prefix}setprefix <new prefix>\`\n` +
                `> The prefix cannot exceed 3 characters.`;

            return reply(message, buildContainer(body, requestedBy));
        }

        if (newPrefix.length > 3) {
            return reply(message, buildContainer(`> A prefix cannot exceed 3 characters.`, requestedBy));
        }

        try {
            client.db.prefixes.set(message.guild.id, { prefix: newPrefix });
        } catch (err) {
            console.error(err);

            const body =
                `> An error occurred while updating the prefix.\n` +
                `\`\`\`\n${err.message}\n\`\`\``;

            return reply(message, buildContainer(body, requestedBy));
        }

        const body =
            `> **Previous Prefix:** \`${currentPrefix}\`\n` +
            `> **New Prefix:** \`${newPrefix}\`\n\n` +
            `> The server prefix has been updated successfully.`;

        return reply(message, buildContainer(body, requestedBy));
    },
};
