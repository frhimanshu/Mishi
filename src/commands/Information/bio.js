const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require('discord.js');

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

module.exports = {
    name: 'bio',
    description: "Manage your profile bio.",
    category: 'Information',
    subCommands: ['set', 'clear'],
    slashOptions: [
        {
            name: 'action',
            description: 'Set or clear your bio',
            type: 3,
            required: true,
            choices: [
                { name: 'set', value: 'set' },
                { name: 'clear', value: 'clear' }
            ]
        },
        {
            name: 'text',
            description: 'The bio text (required for set)',
            type: 3,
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

        return this.execute(interactionWrapper, args, client);
    },

    async execute(message, args, client) {
        const prefix = client.prefix;
        const sub = args[0]?.toLowerCase();
        const user = message.author;

        const buildContainer = (bodyContent) => {
            const container = new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Requested by **${user.username}**`))
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
            return container;
        };

        if (sub === 'set') {
            const bioText = args.slice(1).join(' ');

            if (!bioText) {
                const usageContainer = buildContainer(
                    `\`\`\` <> : Required | [] : Optional \`\`\`\n` +
                    `> **\`${prefix}bio set <text>\`**\n` +
                    `> Sets your profile bio.`
                );
                return message.reply({
                    components: [usageContainer],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            if (bioText.length > 100) {
                const errorContainer = buildContainer(`> Bio cannot exceed 100 characters.`);
                return message.reply({
                    components: [errorContainer],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            const profile = client.db.profiles.get(user.id) || {};
            profile.bio = bioText;
            client.db.profiles.set(user.id, profile);

            const successContainer = buildContainer(`> Your bio has been set to \`${bioText}\``);
            return message.reply({
                components: [successContainer],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        if (sub === 'clear') {
            const profile = client.db.profiles.get(user.id) || {};
            profile.bio = "No bio is set.";
            client.db.profiles.set(user.id, profile);

            const clearContainer = buildContainer(`> Your bio has been cleared.`);
            return message.reply({
                components: [clearContainer],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const helpHeading = new TextDisplayBuilder()
            .setContent(`### Bio Command [${module.exports.subCommands.length}]`);

        const helpBody = new TextDisplayBuilder()
            .setContent(
                `> **\`${prefix}bio set <text>\`**\n` +
                `> Sets your profile bio.\n\n` +
                `> **\`${prefix}bio clear\`**\n` +
                `> Clears your profile bio.`
            );

        const helpContainer = new ContainerBuilder().setAccentColor(PINK)
            .addTextDisplayComponents(helpHeading)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(helpBody)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Requested by **${user.username}**`))
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

        return message.reply({
            components: [helpContainer],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    }
};
