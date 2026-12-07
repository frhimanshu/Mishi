const {
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MediaGalleryBuilder,
    MediaGalleryItemBuilder,
    MessageFlags
} = require('discord.js');

const config = require('../../config.js');
const fs = require('fs');
const path = require('path');

const PINK = 0xFCE0E5;

const HELP_BANNER =
    'https://cdn.discordapp.com/attachments/1538124709005107320/1554113384876605470/88t7st5.png?ex=6abbb460&is=6aba62e0&hm=302a91b44637759bd1f16618db0ff62440110bb2c5d1d773af98bd32947c3d72&animated=true';

const ALLOWED_CATEGORIES = [
    'Information',
    'Music',
    'Favourite',
    'Config',
    'Spotify'
];

const categoryOrder = [
    'Information',
    'Music',
    'Favourite',
    'Config',
    'Spotify'
];

const FOOTER_TEXT =
    '-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**';

const clean = name => String(name).trim();

const MODULE_DESCRIPTIONS = {
    Information:
        'View information about Mishi and your server.',
    Music:
        'Listen to music and manage your playback.',
    Favourite:
        'Save and manage your favourite songs.',
    Config:
        'Configure Mishi settings for your server.',
    Spotify:
        'Connect Spotify and manage your playlists.'
};

const OPTION_DESCRIPTIONS = {
    home:
        'Go back to the main help overview',
    Information:
        'Ping, uptime, stats, profile and support info',
    Music:
        'Play music from Spotify, YouTube, SoundCloud and more',
    Favourite:
        'Like songs, view your list and play your favourites',
    Config:
        'Prefix, 24/7 mode, music panel, branding and server settings',
    Spotify:
        'Connect your Spotify account and manage your playlists'
};

function loadCategories(commandsPath) {
    if (!fs.existsSync(commandsPath)) {
        return [];
    }

    return fs
        .readdirSync(commandsPath)
        .filter(file => {
            const fullPath =
                path.join(
                    commandsPath,
                    file
                );

            try {
                return fs
                    .statSync(fullPath)
                    .isDirectory();
            } catch {
                return false;
            }
        })
        .filter(folder =>
            ALLOWED_CATEGORIES.includes(
                clean(folder)
            )
        );
}

function sortCategories(categories) {
    return categories.sort((a, b) => {
        const indexA =
            categoryOrder.indexOf(clean(a));

        const indexB =
            categoryOrder.indexOf(clean(b));

        if (
            indexA === -1 &&
            indexB === -1
        ) {
            return a.localeCompare(b);
        }

        if (indexA === -1) {
            return 1;
        }

        if (indexB === -1) {
            return -1;
        }

        return indexA - indexB;
    });
}

function loadCategoryData(
    commandsPath,
    categories
) {
    const categoryData = {};

    for (const category of categories) {
        const categoryPath =
            path.join(
                commandsPath,
                category
            );

        const key = clean(category);

        categoryData[key] = [];

        let commandFiles = [];

        try {
            commandFiles =
                fs
                    .readdirSync(
                        categoryPath
                    )
                    .filter(file =>
                        file.endsWith('.js')
                    );
        } catch (error) {
            console.error(
                `Error reading category ${category}:`,
                error
            );

            continue;
        }

        for (const file of commandFiles) {
            const filePath =
                path.join(
                    categoryPath,
                    file
                );

            try {
                delete require.cache[
                    require.resolve(
                        filePath
                    )
                ];

                const command =
                    require(filePath);

                if (
                    command &&
                    command.name
                ) {
                    categoryData[
                        key
                    ].push({
                        name:
                            command.name
                    });
                }
            } catch (error) {
                console.error(
                    `Error loading command at ${filePath}:`,
                    error
                );
            }
        }

        categoryData[
            key
        ].sort(
            (a, b) =>
                a.name.localeCompare(
                    b.name
                )
        );
    }

    return categoryData;
}

function findCommand(
    commandsPath,
    categories,
    search
) {
    let foundCommand = null;
    let commandCategory = null;

    for (const category of categories) {
        const categoryPath =
            path.join(
                commandsPath,
                category
            );

        let commandFiles = [];

        try {
            commandFiles =
                fs
                    .readdirSync(
                        categoryPath
                    )
                    .filter(file =>
                        file.endsWith('.js')
                    );
        } catch {
            continue;
        }

        for (const file of commandFiles) {
            const filePath =
                path.join(
                    categoryPath,
                    file
                );

            try {
                delete require.cache[
                    require.resolve(
                        filePath
                    )
                ];

                const command =
                    require(filePath);

                const commandName =
                    command.name
                        ?.toLowerCase();

                const aliases =
                    Array.isArray(
                        command.aliases
                    )
                        ? command.aliases.map(
                            alias =>
                                String(
                                    alias
                                ).toLowerCase()
                        )
                        : [];

                if (
                    commandName === search ||
                    aliases.includes(search)
                ) {
                    foundCommand =
                        command;

                    commandCategory =
                        clean(category);

                    break;
                }
            } catch (error) {
                console.error(
                    `Error loading command at ${filePath}:`,
                    error
                );
            }
        }

        if (foundCommand) {
            break;
        }
    }

    return {
        foundCommand,
        commandCategory
    };
}

function buildSelectMenu(categories) {
    const sortedCategories =
        sortCategories(
            categories.filter(category =>
                ALLOWED_CATEGORIES.includes(
                    clean(category)
                )
            )
        );

    const options =
        sortedCategories.map(
            category => ({
                label:
                    clean(category),
                value:
                    clean(category),
                description:
                    OPTION_DESCRIPTIONS[
                        clean(category)
                    ] ||
                    `Explore the ${clean(category).toLowerCase()} module`
            })
        );

    options.unshift({
        label:
            'Home Dashboard',
        value:
            'home',
        description:
            OPTION_DESCRIPTIONS.home
    });

    const selectMenu =
        new StringSelectMenuBuilder()
            .setCustomId(
                'help_menu'
            )
            .setPlaceholder(
                'Choose a category...'
            )
            .addOptions(
                options
            );

    const row =
        new ActionRowBuilder()
            .addComponents(
                selectMenu
            );

    return {
        selectMenu,
        row
    };
}

function buildHomeContainer({
    botName,
    categories,
    requestedBy,
    selectRow
}) {
    const banner =
        new MediaGalleryBuilder()
            .addItems(
                new MediaGalleryItemBuilder()
                    .setURL(
                        HELP_BANNER
                    )
            );

    const header =
        new TextDisplayBuilder()
            .setContent(
                `### **${botName}**`
            );

    const description =
        new TextDisplayBuilder()
            .setContent(
                `> **${botName}** is a feature-rich music bot providing high-quality playback, seamless queue management, playlists, favourites, and a smooth listening experience.\n\n` +
                `-# Select an option below to explore more.`
            );

    const stats =
        new TextDisplayBuilder()
            .setContent(
                `**Available Modules:** \`${categories.length}\`\n` +
                `**Requested By:** ${requestedBy}`
            );

    return new ContainerBuilder()
        .setAccentColor(
            PINK
        )
        .addMediaGalleryComponents(
            banner
        )
        .addSeparatorComponents(
            new SeparatorBuilder()
        )
        .addTextDisplayComponents(
            header
        )
        .addTextDisplayComponents(
            description
        )
        .addSeparatorComponents(
            new SeparatorBuilder()
        )
        .addTextDisplayComponents(
            stats
        )
        .addSeparatorComponents(
            new SeparatorBuilder()
        )
        .addActionRowComponents(
            selectRow
        )
        .addSeparatorComponents(
            new SeparatorBuilder()
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder()
                .setContent(
                    FOOTER_TEXT
                )
        );
}

function splitCommands(
    commands,
    maxLength = 3600
) {
    const chunks = [];
    let current = '';

    for (const command of commands) {
        const next =
            current.length === 0
                ? command
                : `${current}, ${command}`;

        if (
            next.length > maxLength &&
            current.length > 0
        ) {
            chunks.push(current);
            current = command;
        } else {
            current = next;
        }
    }

    if (current.length > 0) {
        chunks.push(current);
    }

    return chunks;
}

function buildCategoryContainer({
    category,
    commandsList,
    selectRow
}) {
    const moduleDescription =
        MODULE_DESCRIPTIONS[
            category
        ] ||
        `Explore the ${category.toLowerCase()} module.`;

    const container =
        new ContainerBuilder()
            .setAccentColor(
                PINK
            )
            .addTextDisplayComponents(
                new TextDisplayBuilder()
                    .setContent(
                        `### **${category}**`
                    )
            )
            .addTextDisplayComponents(
                new TextDisplayBuilder()
                    .setContent(
                        moduleDescription
                    )
            )
            .addSeparatorComponents(
                new SeparatorBuilder()
            );

    const commandNames =
        commandsList.map(
            command =>
                command.name
        );

    if (commandNames.length === 0) {
        container.addTextDisplayComponents(
            new TextDisplayBuilder()
                .setContent(
                    '```No commands available```'
                )
        );
    } else {
        const commandChunks =
            splitCommands(
                commandNames
            );

        for (
            const chunk
            of commandChunks
        ) {
            container.addTextDisplayComponents(
                new TextDisplayBuilder()
                    .setContent(
                        `\`\`\`\n${chunk}\n\`\`\``
                    )
            );
        }
    }

    container
        .addTextDisplayComponents(
            new TextDisplayBuilder()
                .setContent(
                    `${commandsList.length} commands`
                )
        )
        .addSeparatorComponents(
            new SeparatorBuilder()
        )
        .addActionRowComponents(
            selectRow
        )
        .addSeparatorComponents(
            new SeparatorBuilder()
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder()
                .setContent(
                    FOOTER_TEXT
                )
        );

    return container;
}

function buildCommandDetail({
    foundCommand,
    commandCategory,
    prefixSymbol,
    subSearch
}) {
    let displayName =
        foundCommand.name;

    let displayUsage =
        foundCommand.usage;

    let displayExample =
        foundCommand.example;

    let displayAliases =
        foundCommand.aliases;

    if (
        subSearch &&
        Array.isArray(
            foundCommand.slashOptions
        )
    ) {
        const sub =
            foundCommand.slashOptions.find(
                option =>
                    option.type === 1 &&
                    (
                        option.name
                            ?.toLowerCase() ===
                        subSearch ||
                        (
                            Array.isArray(
                                option.aliases
                            ) &&
                            option.aliases
                                .map(
                                    alias =>
                                        String(
                                            alias
                                        ).toLowerCase()
                                )
                                .includes(
                                    subSearch
                                )
                        )
                    )
            );

        if (sub) {
            displayName =
                `${foundCommand.name} ${sub.name}`;

            displayAliases =
                sub.aliases || [];

            displayUsage =
                `${foundCommand.name} ${sub.name}`;

            if (
                Array.isArray(
                    sub.options
                )
            ) {
                for (
                    const option
                    of sub.options
                ) {
                    displayUsage +=
                        option.required
                            ? ` <${option.name}>`
                            : ` [${option.name}]`;
                }
            }

            displayExample =
                `${foundCommand.name} ${sub.name}`;

            if (
                Array.isArray(
                    sub.options
                ) &&
                sub.options.length
            ) {
                const option =
                    sub.options[0];

                if (
                    option.type === 8
                ) {
                    displayExample +=
                        ' @Role';
                } else if (
                    option.type === 6
                ) {
                    displayExample +=
                        ' @User';
                } else if (
                    [
                        'song',
                        'query'
                    ].includes(
                        option.name
                    )
                ) {
                    displayExample +=
                        ' imagine dragons believer';
                } else {
                    displayExample +=
                        ` ${option.name}`;
                }
            }
        }
    }

    let usage =
        `${prefixSymbol}${displayName}`;

    if (displayUsage) {
        usage =
            `${prefixSymbol}${displayUsage}`;
    } else if (
        Array.isArray(
            foundCommand.slashOptions
        ) &&
        foundCommand.slashOptions.length &&
        !subSearch
    ) {
        for (
            const option
            of foundCommand.slashOptions
        ) {
            usage +=
                option.required
                    ? ` <${option.name}>`
                    : ` [${option.name}]`;
        }
    }

    let example =
        `${prefixSymbol}${displayName}`;

    if (displayExample) {
        example =
            `${prefixSymbol}${displayExample}`;
    } else if (
        Array.isArray(
            foundCommand.slashOptions
        ) &&
        foundCommand.slashOptions.length &&
        !subSearch
    ) {
        const option =
            foundCommand.slashOptions[0];

        if (
            [
                'song',
                'query'
            ].includes(
                option.name
            )
        ) {
            example +=
                ' imagine dragons believer';
        } else if (
            option.name === 'user'
        ) {
            example +=
                ' @user';
        } else {
            example +=
                ` ${option.name}`;
        }
    }

    const aliases =
        Array.isArray(
            displayAliases
        ) &&
        displayAliases.length
            ? displayAliases
                .map(
                    alias =>
                        `\`${alias}\``
                )
                .join(', ')
            : 'None';

    return new ContainerBuilder()
        .setAccentColor(
            PINK
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder()
                .setContent(
                    `### **Command Details**`
                )
        )
        .addSeparatorComponents(
            new SeparatorBuilder()
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder()
                .setContent(
                    `**Command:** \`${usage}\`\n` +
                    `**Category:** ${commandCategory}\n` +
                    `**Aliases:** ${aliases}\n` +
                    `**Example:** \`${example}\``
                )
        )
        .addSeparatorComponents(
            new SeparatorBuilder()
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder()
                .setContent(
                    FOOTER_TEXT
                )
        );
}

async function runMenu({
    authorId,
    botName,
    requestedBy,
    commandsPath,
    send
}) {
    const categories =
        loadCategories(
            commandsPath
        );

    const categoryData =
        loadCategoryData(
            commandsPath,
            categories
        );

    const {
        selectMenu,
        row
    } = buildSelectMenu(
        categories
    );

    const homeContainer =
        buildHomeContainer({
            botName,
            categories,
            requestedBy,
            selectRow:
                row
        });

    const sentMessage =
        await send({
            components: [
                homeContainer
            ],
            flags:
                MessageFlags.IsComponentsV2
        });

    let lastContainer =
        homeContainer;

    const collector =
        sentMessage.createMessageComponentCollector({
            time: 120000
        });

    collector.on(
        'collect',
        async interaction => {
            if (
                interaction.user.id !==
                authorId
            ) {
                const denied =
                    new ContainerBuilder()
                        .setAccentColor(
                            PINK
                        )
                        .addTextDisplayComponents(
                            new TextDisplayBuilder()
                                .setContent(
                                    'You cannot interact with this menu'
                                )
                        );

                return interaction.reply({
                    components: [
                        denied
                    ],
                    flags:
                        MessageFlags.Ephemeral |
                        MessageFlags.IsComponentsV2
                });
            }

            if (
                interaction.isStringSelectMenu()
            ) {
                const selected =
                    interaction.values[0];

                if (
                    selected ===
                    'home'
                ) {
                    lastContainer =
                        homeContainer;

                    return interaction.update({
                        components: [
                            homeContainer
                        ],
                        flags:
                            MessageFlags.IsComponentsV2
                    });
                }

                if (
                    !ALLOWED_CATEGORIES.includes(
                        selected
                    )
                ) {
                    return interaction
                        .deferUpdate()
                        .catch(() => {});
                }

                const commandsList =
                    categoryData[
                        selected
                    ] || [];

                const categoryContainer =
                    buildCategoryContainer({
                        category:
                            selected,
                        commandsList,
                        selectRow:
                            row
                    });

                lastContainer =
                    categoryContainer;

                return interaction.update({
                    components: [
                        categoryContainer
                    ],
                    flags:
                        MessageFlags.IsComponentsV2
                });
            }
        }
    );

    collector.on(
        'end',
        () => {
            selectMenu
                .setDisabled(
                    true
                )
                .setPlaceholder(
                    'Session Timed Out'
                );

            sentMessage
                .edit({
                    components: [
                        lastContainer
                    ],
                    flags:
                        MessageFlags.IsComponentsV2
                })
                .catch(() => {});
        }
    );
}

module.exports = {
    name: 'help',

    category:
        'Information',

    aliases: ['h'],

    description:
        'Shows all commands',

    slashOptions: [
        {
            name:
                'command',
            description:
                'Shows information about a command',
            type:
                3,
            required:
                false,
            autocomplete:
                true
        }
    ],

    autocomplete: async (
        interaction,
        client
    ) => {
        const focusedValue =
            interaction.options
                .getFocused()
                .toLowerCase();

        const commandsPath =
            path.join(
                __dirname,
                '..',
                '..',
                'commands'
            );

        const allCommands = [];

        const categories =
            loadCategories(
                commandsPath
            );

        for (
            const category
            of categories
        ) {
            const categoryPath =
                path.join(
                    commandsPath,
                    category
                );

            let commandFiles = [];

            try {
                commandFiles =
                    fs
                        .readdirSync(
                            categoryPath
                        )
                        .filter(
                            file =>
                                file.endsWith(
                                    '.js'
                                )
                        );
            } catch {
                continue;
            }

            for (
                const file
                of commandFiles
            ) {
                const filePath =
                    path.join(
                        categoryPath,
                        file
                    );

                try {
                    delete require.cache[
                        require.resolve(
                            filePath
                        )
                    ];

                    const command =
                        require(
                            filePath
                        );

                    if (
                        command.name
                    ) {
                        allCommands.push({
                            name:
                                command.name
                        });
                    }
                } catch {
                    continue;
                }
            }
        }

        const filtered =
            allCommands
                .filter(
                    command =>
                        command.name
                            .toLowerCase()
                            .includes(
                                focusedValue
                            )
                )
                .slice(
                    0,
                    25
                )
                .map(
                    command => ({
                        name:
                            command.name,
                        value:
                            command.name
                    })
                );

        await interaction
            .respond(
                filtered
            )
            .catch(
                () => {}
            );
    },

    async slashExecute(
        interaction,
        client
    ) {
        const commandName =
            interaction.options
                .getString(
                    'command'
                );

        const commandsPath =
            path.join(
                __dirname,
                '..',
                '..',
                'commands'
            );

        if (commandName) {
            const categories =
                loadCategories(
                    commandsPath
                );

            const search =
                commandName
                    .trim()
                    .toLowerCase()
                    .split(
                        /\s+/
                    )[0];

            const {
                foundCommand,
                commandCategory
            } = findCommand(
                commandsPath,
                categories,
                search
            );

            if (
                !foundCommand
            ) {
                const errorContainer =
                    new ContainerBuilder()
                        .setAccentColor(
                            PINK
                        )
                        .addTextDisplayComponents(
                            new TextDisplayBuilder()
                                .setContent(
                                    `Command \`${commandName}\` not found`
                                )
                        );

                return interaction.reply({
                    components: [
                        errorContainer
                    ],
                    flags:
                        MessageFlags.IsComponentsV2
                });
            }

            const parts =
                commandName
                    .trim()
                    .split(
                        /\s+/
                    );

            const subSearch =
                parts[1]
                    ?.toLowerCase();

            const container =
                buildCommandDetail({
                    foundCommand,
                    commandCategory,
                    prefixSymbol:
                        '/',
                    subSearch
                });

            return interaction.reply({
                components: [
                    container
                ],
                flags:
                    MessageFlags.IsComponentsV2
            });
        }

        await runMenu({
            authorId:
                interaction.user.id,

            botName:
                client.user.username,

            requestedBy:
                interaction.user.displayName,

            commandsPath,

            send: payload =>
                interaction.reply({
                    ...payload,
                    fetchReply:
                        true
                })
        });
    },

    async execute(
        message,
        args
    ) {
        const client =
            message.client;

        const commandName =
            args[0];

        const commandsPath =
            path.join(
                __dirname,
                '..',
                '..',
                'commands'
            );

        let serverPrefix =
            config.prefix || '.';

        try {
            const prefixData =
                client.db?.prefixes?.get(
                    message.guild.id
                );

            if (
                prefixData &&
                prefixData.prefix
            ) {
                serverPrefix =
                    prefixData.prefix;
            }
        } catch {}

        if (commandName) {
            const categories =
                loadCategories(
                    commandsPath
                );

            const search =
                commandName
                    .trim()
                    .toLowerCase()
                    .split(
                        /\s+/
                    )[0];

            const {
                foundCommand,
                commandCategory
            } = findCommand(
                commandsPath,
                categories,
                search
            );

            if (
                !foundCommand
            ) {
                const errorContainer =
                    new ContainerBuilder()
                        .setAccentColor(
                            PINK
                        )
                        .addTextDisplayComponents(
                            new TextDisplayBuilder()
                                .setContent(
                                    `Command \`${commandName}\` not found`
                                )
                        );

                return message.channel.send({
                    components: [
                        errorContainer
                    ],
                    flags:
                        MessageFlags.IsComponentsV2
                });
            }

            const subSearch =
                args[1]
                    ?.toLowerCase();

            const container =
                buildCommandDetail({
                    foundCommand,
                    commandCategory,
                    prefixSymbol:
                        serverPrefix,
                    subSearch
                });

            return message.channel.send({
                components: [
                    container
                ],
                flags:
                    MessageFlags.IsComponentsV2
            });
        }

        await runMenu({
            authorId:
                message.author.id,

            botName:
                client.user.username,

            requestedBy:
                message.author.displayName,

            commandsPath,

            send: payload =>
                message.channel.send(
                    payload
                )
        });
    }
};