    const {
        ActionRowBuilder,
        ButtonBuilder,
        ButtonStyle,
        StringSelectMenuBuilder,
        ModalBuilder,
        TextInputBuilder,
        TextInputStyle,
        ContainerBuilder,
        TextDisplayBuilder,
        SeparatorBuilder,
        MessageFlags
    } = require("discord.js");

    const Fonts = [
        { name: "gg Sans", value: "11" },
        { name: "Tempo", value: "12" },
        { name: "Sakura", value: "3" },
        { name: "Jellybean", value: "4" },
        { name: "Modern", value: "6" },
        { name: "Medieval", value: "7" },
        { name: "8Bit", value: "8" },
        { name: "Vampyre", value: "10" },
        { name: "Monkey Bars", value: "13" },
        { name: "Mainframe", value: "14" },
        { name: "Headbang", value: "15" },
        { name: "Journal", value: "16" }
    ];

    const Effects = [
        { name: "Solid", value: "1", colors: 1 },
        { name: "Gradient", value: "2", colors: 2 },
        { name: "Neon", value: "3", colors: 1 },
        { name: "Toon", value: "4", colors: 1 },
        { name: "Pop", value: "5", colors: 1 },
        { name: "Glow", value: "6", colors: 1 },
        { name: "Prism", value: "7", colors: 5 },
        { name: "Gummy", value: "8", colors: 4 }
    ];

    const Presets = [
        { name: "Red & Black", colors: ["#FF0000", "#000000"] },
        { name: "Blue & Gold", colors: ["#0066FF", "#FFD700"] },
        { name: "Purple & Pink", colors: ["#8B00FF", "#FF69B4"] },
        { name: "Pastel Pink", colors: ["#FFCCE7", "#D33FDD"] },
        { name: "Green & Black", colors: ["#00FF00", "#000000"] },
        { name: "Cyan & Blue", colors: ["#00FFFF", "#0066FF"] },
        { name: "Orange & Red", colors: ["#FF8C00", "#FF0000"] },
        { name: "Pink & Purple", colors: ["#FF1493", "#8A2BE2"] },
        { name: "Yellow & Orange", colors: ["#FFFF00", "#FF8C00"] },
        { name: "Aqua & Purple", colors: ["#00FFFF", "#8000FF"] },
        { name: "Sky & Blue", colors: ["#00BFFF", "#0000FF"] },
        { name: "Lime & Green", colors: ["#7FFF00", "#00FF00"] },
        { name: "Gold & White", colors: ["#FFD700", "#FFFFFF"] },
        { name: "White & Gray", colors: ["#FFFFFF", "#808080"] },
        { name: "Black & White", colors: ["#000000", "#FFFFFF"] },
        { name: "Rose & Red", colors: ["#FF007F", "#FF0000"] },
        { name: "Violet & Blue", colors: ["#8A2BE2", "#0000FF"] },
        { name: "Mint & Cyan", colors: ["#98FF98", "#00FFFF"] },
        { name: "Coral & Pink", colors: ["#FF7F50", "#FF69B4"] },
        { name: "Lavender & Purple", colors: ["#E6E6FA", "#800080"] },
        { name: "Ice & Cyan", colors: ["#E0FFFF", "#00FFFF"] },
        { name: "Fire", colors: ["#FF0000", "#FF8C00", "#FFFF00"] },
        { name: "Ocean", colors: ["#00FFFF", "#0080FF", "#000080"] },
        { name: "Galaxy", colors: ["#8A2BE2", "#4B0082", "#0000FF"] },
        { name: "Rainbow", colors: ["#FF0000", "#FF8C00", "#FFFF00", "#00FF00", "#0080FF"] }
    ];

    function getFont(id) {
        return Fonts.find(font => String(font.value) === String(id)) || Fonts[0];
    }

    function getEffect(id) {
        return Effects.find(effect => String(effect.value) === String(id)) || Effects[0];
    }

    function getPreset(name) {
        return Presets.find(preset => preset.name === name);
    }

    function hexToInt(hex) {
        return parseInt(hex.replace("#", ""), 16);
    }

    function normalizeColors(colors, amount) {
        const result = Array.isArray(colors) && colors.length
            ? [...colors]
            : ["#FFFFFF"];

        while (result.length < amount) {
            result.push(result[result.length - 1]);
        }

        return result
            .slice(0, amount)
            .map(hexToInt);
    }

    function buildPanel(user, state) {
        const font = getFont(state.font);
        const effect = getEffect(state.effect);

        const fontSelect = new StringSelectMenuBuilder()
            .setCustomId("customname_font")
            .setPlaceholder(`Font: ${font.name}`)
            .addOptions(
                Fonts.map(item => ({
                    label: item.name,
                    value: item.value,
                    description: `Use ${item.name} font`,
                    default: String(item.value) === String(state.font)
                }))
            );

        const effectSelect = new StringSelectMenuBuilder()
            .setCustomId("customname_effect")
            .setPlaceholder(`Effect: ${effect.name}`)
            .addOptions(
                Effects.map(item => ({
                    label: item.name,
                    value: item.value,
                    description: `${item.colors} color${item.colors > 1 ? "s" : ""} required`,
                    default: String(item.value) === String(state.effect)
                }))
            );

        const presetSelect = new StringSelectMenuBuilder()
            .setCustomId("customname_preset")
            .setPlaceholder("Select a color preset")
            .addOptions(
                Presets.map(item => ({
                    label: item.name,
                    value: item.name,
                    description: item.colors.join("  •  ")
                }))
            );

        const renameButton = new ButtonBuilder()
            .setCustomId("customname_rename")
            .setLabel("Edit Name")
            .setStyle(ButtonStyle.Secondary);

        const hexButton = new ButtonBuilder()
            .setCustomId("customname_hex")
            .setLabel("Custom Colors")
            .setStyle(ButtonStyle.Secondary);

        const applyButton = new ButtonBuilder()
            .setCustomId("customname_apply")
            .setLabel("Save")
            .setStyle(ButtonStyle.Success);

        const applyAllButton = new ButtonBuilder()
            .setCustomId("customname_apply_all")
            .setLabel("Apply Everywhere")
            .setStyle(ButtonStyle.Primary);

        const resetButton = new ButtonBuilder()
            .setCustomId("customname_reset")
            .setLabel("Reset")
            .setStyle(ButtonStyle.Danger);

        const closeButton = new ButtonBuilder()
            .setCustomId("customname_close")
            .setLabel("Close")
            .setStyle(ButtonStyle.Secondary);

        const colorList = state.colors.join("  →  ");

        return new ContainerBuilder()
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `### Name Studio\n` +
                    `-# Customize your bot's display name and style.`
                )
            )

            .addSeparatorComponents(
                new SeparatorBuilder()
            )

            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `### Current Configuration\n\n` +
                    `**Display Name**\n` +
                    `> ${state.name}\n\n` +
                    `**Font**\n` +
                    `> ${font.name}\n\n` +
                    `**Effect**\n` +
                    `> ${effect.name}\n\n` +
                    `**Colors**\n` +
                    `> ${colorList}`
                )
            )

            .addSeparatorComponents(
                new SeparatorBuilder()
            )

            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `### Typography\n` +
                    `-# Select the font you want to use for the display name.`
                )
            )

            .addActionRowComponents(
                new ActionRowBuilder().addComponents(fontSelect)
            )

            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `### Visual Effect\n` +
                    `-# Choose how the selected colors should appear.`
                )
            )

            .addActionRowComponents(
                new ActionRowBuilder().addComponents(effectSelect)
            )

            .addSeparatorComponents(
                new SeparatorBuilder()
            )

            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `### Color Configuration\n` +
                    `-# Choose a predefined palette or enter your own HEX colors.`
                )
            )

            .addActionRowComponents(
                new ActionRowBuilder().addComponents(presetSelect)
            )

            .addActionRowComponents(
                new ActionRowBuilder().addComponents(
                    hexButton,
                    renameButton
                )
            )

            .addSeparatorComponents(
                new SeparatorBuilder()
            )

            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `### Actions\n` +
                    `-# Save the current configuration or synchronize it across your servers.`
                )
            )

            .addActionRowComponents(
                new ActionRowBuilder().addComponents(
                    applyButton,
                    applyAllButton
                )
            )

            .addActionRowComponents(
                new ActionRowBuilder().addComponents(
                    resetButton,
                    closeButton
                )
            )

            .addSeparatorComponents(
                new SeparatorBuilder()
            )

            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `-# Opened by ${user.username}`
                )
            );
    }

    async function applyStyle(guild, state, client) {
        const effect = getEffect(state.effect);

        await client.rest.patch(
            `/guilds/${guild.id}/members/@me`,
            {
                body: {
                    nick: state.name,
                    display_name_font_id: Number(state.font),
                    display_name_effect_id: Number(state.effect),
                    display_name_colors: normalizeColors(
                        state.colors,
                        effect.colors
                    )
                }
            }
        );
    }

    async function resetStyle(guild, client) {
        await client.rest.patch(
            `/guilds/${guild.id}/members/@me`,
            {
                body: {
                    display_name_font_id: null,
                    display_name_effect_id: null,
                    display_name_colors: null
                }
            }
        );
    }

    function errorPanel(message) {
        return new ContainerBuilder()
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `### Operation Failed\n\n` +
                    `> ${message}`
                )
            );
    }

    module.exports = {
        name: "customname",

        category: "Config",

    aliases: [
        "cn",
        "nt"
    ],

        description: "Customize the bot display name style.",

        args: false,
        usage: "",
        cooldown: 5,
        botPerms: ["ManageNicknames"],
        owner: true,
        slashOptions: [],

        async slashExecute(interaction, client) {
            const interactionWrapper = {
                guild: interaction.guild,
                channel: interaction.channel,
                author: interaction.user,
                member: interaction.member,
                createdTimestamp: interaction.createdTimestamp,

                reply: async options => {
                    if (interaction.deferred) {
                        return interaction.editReply(options);
                    }

                    if (interaction.replied) {
                        return interaction.followUp(options);
                    }

                    return interaction.reply(options);
                }
            };

            return this.execute(
                interactionWrapper,
                [],
                client,
                client.prefix
            );
        },

        async execute(message, args, client, prefix) {
            if (!message.guild) {
                return message.reply({
                    content: "This command can only be used inside a server.",
                    allowedMentions: {
                        repliedUser: false,
                        parse: []
                    }
                });
            }

            const botMember =
                message.guild.members.me ||
                await message.guild.members.fetchMe().catch(() => null);

            if (!botMember) {
                return message.reply({
                    content: "I could not find my server member.",
                    allowedMentions: {
                        repliedUser: false,
                        parse: []
                    }
                });
            }

            if (!botMember.permissions.has("ManageNicknames")) {
                return message.reply({
                    content: "I need the Change Nicknames permission to use this command.",
                    allowedMentions: {
                        repliedUser: false,
                        parse: []
                    }
                });
            }

            const currentName =
                botMember.displayName ||
                client.user.username;

            const state = {
                name: currentName,
                font: 11,
                effect: 1,
                colors: ["#FFFFFF"]
            };

            const panel = await message.reply({
                components: [
                    buildPanel(message.author, state)
                ],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: {
                    repliedUser: false,
                    parse: []
                }
            });

            const collector = panel.createMessageComponentCollector({
                time: 300000
            });

            collector.on("collect", async interaction => {
                if (interaction.user.id !== message.author.id) {
                    return interaction.reply({
                        content: "This customization panel belongs to another user.",
                        ephemeral: true
                    });
                }

                try {
                    if (interaction.isStringSelectMenu()) {
                        if (interaction.customId === "customname_font") {
                            state.font = Number(interaction.values[0]);

                            return interaction.update({
                                components: [
                                    buildPanel(message.author, state)
                                ]
                            });
                        }

                        if (interaction.customId === "customname_effect") {
                            state.effect = Number(interaction.values[0]);

                            const effect = getEffect(state.effect);

                            while (state.colors.length < effect.colors) {
                                state.colors.push(
                                    state.colors[state.colors.length - 1] ||
                                    "#FFFFFF"
                                );
                            }

                            state.colors = state.colors.slice(
                                0,
                                effect.colors
                            );

                            return interaction.update({
                                components: [
                                    buildPanel(message.author, state)
                                ]
                            });
                        }

                        if (interaction.customId === "customname_preset") {
                            const preset = getPreset(interaction.values[0]);

                            if (preset) {
                                state.colors = [...preset.colors];
                            }

                            return interaction.update({
                                components: [
                                    buildPanel(message.author, state)
                                ]
                            });
                        }
                    }

                    if (interaction.isButton()) {
                        if (interaction.customId === "customname_rename") {
                            const modal = new ModalBuilder()
                                .setCustomId("customname_rename_modal")
                                .setTitle("Edit Display Name");

                            const input = new TextInputBuilder()
                                .setCustomId("display_name")
                                .setLabel("Display Name")
                                .setStyle(TextInputStyle.Short)
                                .setRequired(true)
                                .setMinLength(1)
                                .setMaxLength(32)
                                .setValue(state.name);

                            modal.addComponents(
                                new ActionRowBuilder().addComponents(input)
                            );

                            return interaction.showModal(modal);
                        }

                        if (interaction.customId === "customname_hex") {
                            const effect = getEffect(state.effect);

                            const modal = new ModalBuilder()
                                .setCustomId("customname_hex_modal")
                                .setTitle("Custom Colors");

                            for (let i = 0; i < effect.colors; i++) {
                                const input = new TextInputBuilder()
                                    .setCustomId(`color_${i}`)
                                    .setLabel(`Color ${i + 1}`)
                                    .setStyle(TextInputStyle.Short)
                                    .setRequired(true)
                                    .setMaxLength(7)
                                    .setPlaceholder("#FFFFFF")
                                    .setValue(
                                        state.colors[i] ||
                                        state.colors[0] ||
                                        "#FFFFFF"
                                    );

                                modal.addComponents(
                                    new ActionRowBuilder().addComponents(input)
                                );
                            }

                            return interaction.showModal(modal);
                        }

                        if (interaction.customId === "customname_apply") {
                            await interaction.deferUpdate();

                            await applyStyle(
                                message.guild,
                                state,
                                client
                            );

                            return interaction.editReply({
                                components: [
                                    new ContainerBuilder()
                                        .addTextDisplayComponents(
                                            new TextDisplayBuilder().setContent(
                                                `### Style Saved\n\n` +
                                                `> **Name:** ${state.name}\n` +
                                                `> **Font:** ${getFont(state.font).name}\n` +
                                                `> **Effect:** ${getEffect(state.effect).name}\n` +
                                                `> **Colors:** ${state.colors.join("  •  ")}`
                                            )
                                        )
                                ]
                            });
                        }

                        if (interaction.customId === "customname_apply_all") {
                            await interaction.deferUpdate();

                            let success = 0;
                            let failed = 0;

                            for (const guild of client.guilds.cache.values()) {
                                try {
                                    await applyStyle(
                                        guild,
                                        state,
                                        client
                                    );

                                    success++;
                                } catch {
                                    failed++;
                                }
                            }

                            return interaction.editReply({
                                components: [
                                    new ContainerBuilder()
                                        .addTextDisplayComponents(
                                            new TextDisplayBuilder().setContent(
                                                `### Style Synchronized\n\n` +
                                                `> **Updated:** ${success} servers\n` +
                                                `> **Failed:** ${failed} servers\n\n` +
                                                `> The selected configuration was applied wherever Discord allowed the bot to update its profile.`
                                            )
                                        )
                                ]
                            });
                        }

                        if (interaction.customId === "customname_reset") {
                            await interaction.deferUpdate();

                            await resetStyle(
                                message.guild,
                                client
                            );

                            return interaction.editReply({
                                components: [
                                    new ContainerBuilder()
                                        .addTextDisplayComponents(
                                            new TextDisplayBuilder().setContent(
                                                `### Style Reset\n\n` +
                                                `> The display name style has been reset to the default configuration.`
                                            )
                                        )
                                ]
                            });
                        }

                        if (interaction.customId === "customname_close") {
                            collector.stop("closed");

                            return interaction.update({
                                components: [
                                    new ContainerBuilder()
                                        .addTextDisplayComponents(
                                            new TextDisplayBuilder().setContent(
                                                `### Name Studio Closed\n\n` +
                                                `> The customization panel has been closed.`
                                            )
                                        )
                                ]
                            });
                        }
                    }

                    if (interaction.isModalSubmit()) {
                        if (interaction.customId === "customname_rename_modal") {
                            const name = interaction.fields
                                .getTextInputValue("display_name")
                                .trim();

                            if (!name) {
                                return interaction.reply({
                                    content: "The display name cannot be empty.",
                                    ephemeral: true
                                });
                            }

                            state.name = name;

                            await interaction.reply({
                                content:
                                    `Display name updated to **${name}**. Press Save to apply it.`,
                                ephemeral: true
                            });

                            return panel.edit({
                                components: [
                                    buildPanel(message.author, state)
                                ]
                            });
                        }

                        if (interaction.customId === "customname_hex_modal") {
                            const effect = getEffect(state.effect);
                            const colors = [];

                            for (let i = 0; i < effect.colors; i++) {
                                const value = interaction.fields
                                    .getTextInputValue(`color_${i}`)
                                    .trim()
                                    .toUpperCase();

                                if (!/^#[0-9A-F]{6}$/.test(value)) {
                                    return interaction.reply({
                                        content:
                                            `Invalid HEX color: ${value}\nUse a format such as #8B00FF.`,
                                        ephemeral: true
                                    });
                                }

                                colors.push(value);
                            }

                            state.colors = colors;

                            await interaction.reply({
                                content:
                                    "The custom colors have been updated. Press Save to apply them.",
                                ephemeral: true
                            });

                            return panel.edit({
                                components: [
                                    buildPanel(message.author, state)
                                ]
                            });
                        }
                    }
                } catch (error) {
                    console.error("[customname]", error);

                    const errorMessage =
                        error?.rawError?.message ||
                        error?.message ||
                        "Unknown Discord API error.";

                    if (!interaction.replied && !interaction.deferred) {
                        return interaction.reply({
                            components: [
                                errorPanel(
                                    errorMessage.slice(0, 1500)
                                )
                            ],
                            flags: MessageFlags.IsComponentsV2,
                            ephemeral: true
                        }).catch(() => {});
                    }

                    return interaction.followUp({
                        content:
                            `Failed to update the name style.\n\`\`\`${errorMessage.slice(0, 1500)}\`\`\``,
                        ephemeral: true
                    }).catch(() => {});
                }
            });

            collector.on("end", async () => {
                await panel.edit({
                    components: [
                        new ContainerBuilder()
                            .addTextDisplayComponents(
                                new TextDisplayBuilder().setContent(
                                    `### Name Studio Expired\n\n` +
                                    `> Run the command again to open a new customization panel.`
                                )
                            )
                    ]
                }).catch(() => {});
            });
        }
    };