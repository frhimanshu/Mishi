const {
    StringSelectMenuBuilder,
    ActionRowBuilder,
    ComponentType,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require('discord.js');

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

const SOURCE_NAMES = {
    'ytmsearch': 'YouTube Music',
    'ytsearch': 'YouTube',
    'spsearch': 'Spotify',
    'dzsearch': 'Deezer',
    'jssearch': 'JioSaavn',
    'gnsearch': 'Gaana',
    'scsearch': 'SoundCloud',
    'amsearch': 'AppleMusic'
};

const VALID_SOURCES = Object.keys(SOURCE_NAMES);

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Music Source\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function buildSuccessBody(previousSource, newSource) {
    const previousName = SOURCE_NAMES[previousSource] || 'Not Set';
    return `> **Previous Source:** \`${previousName}\`\n` +
           `> **New Source:** \`${SOURCE_NAMES[newSource]}\`\n\n` +
           `> Your preferred music source has been updated.`;
}

function getSourceOptions(client) {
    return [
        { label: 'YouTube Music', value: 'ytmsearch', emoji: client.emoji.ytmusic },
        { label: 'YouTube', value: 'ytsearch', emoji: client.emoji.youtube },
        { label: 'Spotify', value: 'spsearch', emoji: client.emoji.spotify },
        { label: 'Deezer', value: 'dzsearch', emoji: client.emoji.deezer },
        { label: 'JioSaavn', value: 'jssearch', emoji: client.emoji.jiosaavn },
        { label: 'Gaana', value: 'gnsearch', emoji: client.emoji.gaana },
        { label: 'SoundCloud', value: 'scsearch', emoji: client.emoji.soundcloud },
        { label: 'AppleMusic',
  value: 'amsearch', emoji:
  client.emoji.applemusic }
    ];
}

module.exports = {
    name: 'source',
    category: 'Config',
    description: 'Set your preferred music source for searches',
    cooldown: 5,
    slashOptions: [
        {
            name: "source",
            description: "Choose your preferred music source",
            type: 3,
            required: true,
            choices: [
                { name: "YouTube Music", value: "ytmsearch" },
                { name: "YouTube", value: "ytsearch" },
                { name: "Spotify", value: "spsearch" },
                { name: "Deezer", value: "dzsearch" },
                { name: "JioSaavn", value: "jssearch" },
                { name: "Gaana", value: "gnsearch" },
                { name: "SoundCloud", value: "scsearch" },
                { name: "AppleMusic", value: "amsearch"}
            ]
        }
    ],

    async slashExecute(interaction, client) {
        const requestedBy = interaction.user.username;

        try {
            const selectedSource = interaction.options.getString("source");
            const currentPref = client.db.userpreferences.get(interaction.user.id);
            const previousSource = currentPref?.musicSource;

            client.db.userpreferences.set(interaction.user.id, {
                musicSource: selectedSource
            });

            const container = buildContainer(buildSuccessBody(previousSource, selectedSource), requestedBy);

            return interaction.reply({
                components: [container],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });

        } catch (error) {
            console.error('Error in source slash command:', error);

            const container = buildContainer(`> An error occurred while saving your preference. Please try again.`, requestedBy);

            return interaction.reply({
                components: [container],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        }
    },

    async execute(message, args, client, prefix) {
        const requestedBy = message.author.username;

        try {
            const sourceOptions = getSourceOptions(client);
            const selectedSource = args[0];

            if (selectedSource && VALID_SOURCES.includes(selectedSource)) {
                const currentPref = client.db.userpreferences.get(message.author.id);
                const previousSource = currentPref?.musicSource;

                client.db.userpreferences.set(message.author.id, {
                    musicSource: selectedSource
                });

                const container = buildContainer(buildSuccessBody(previousSource, selectedSource), requestedBy);

                return message.reply({
                    components: [container],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            const currentPref = client.db.userpreferences.get(message.author.id);
            const currentSourceName = SOURCE_NAMES[currentPref?.musicSource] || 'Not Set';

            const promptBody = new TextDisplayBuilder()
                .setContent(`> **Current Source:** \`${currentSourceName}\`\n> Choose a new preferred source below.`);

            const selectMenu = new StringSelectMenuBuilder()
                .setCustomId('source_select')
                .setPlaceholder('Choose your preferred music source')
                .addOptions(sourceOptions);

            const row = new ActionRowBuilder().addComponents(selectMenu);

            const promptContainer = new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(header(requestedBy))
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(promptBody)
                .addSeparatorComponents(new SeparatorBuilder())
                .addActionRowComponents(row)
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

            const response = await message.reply({
                components: [promptContainer],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });

            const collector = response.createMessageComponentCollector({
                componentType: ComponentType.StringSelect,
                time: 60000,
                filter: (interaction) => interaction.user.id === message.author.id
            });

            collector.on('collect', async (interaction) => {
                try {
                    const newSelected = interaction.values[0];
                    const prevPref = client.db.userpreferences.get(message.author.id);
                    const prevSelected = prevPref?.musicSource;

                    client.db.userpreferences.set(message.author.id, {
                        musicSource: newSelected
                    });

                    const container = buildContainer(buildSuccessBody(prevSelected, newSelected), interaction.user.username);

                    await interaction.update({
                        components: [container],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { parse: [] }
                    });

                } catch (error) {
                    console.error('Error updating user preference:', error);

                    const container = buildContainer(`> An error occurred while saving your preference. Please try again.`, interaction.user.username);

                    await interaction.update({
                        components: [container],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { parse: [] }
                    });
                }
            });

            collector.on('end', (collected, reason) => {
                if (reason === 'time' && collected.size === 0) {
                    response.delete().catch(() => {});
                }
            });

        } catch (error) {
            console.error('Error in source command:', error);

            const container = buildContainer(`> An error occurred while loading the source menu. Please try again.`, requestedBy);

            return message.reply({
                components: [container],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }
    }
};
