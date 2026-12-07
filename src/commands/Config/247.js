const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require('discord.js');

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### 24/7 Mode\n-# Requested by **${requestedBy}**`);
}

function footer() {
    return new TextDisplayBuilder().setContent(FOOTER_TEXT);
}

function buildNoticeContainer(title, body, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`> **${title}**\n> ${body}`))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());
}

function buildStatusContainer({ requestedBy, enabled, voiceId, textId, buttonRow, note }) {
    const statusLines = enabled
        ? `> **Status:** \`Enabled\`\n` +
          `> **Voice Channel:** <#${voiceId}>\n` +
          `> **Text Channel:** <#${textId}>`
        : `> **Status:** \`Disabled\`\n` +
          `> The bot will leave the voice channel once it is left alone.`;

    const container = new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(statusLines))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `> Keep me connected to your voice channel around the clock, even when no one is listening — ideal for uninterrupted playback.`
        ));

    if (buttonRow) {
        container
            .addSeparatorComponents(new SeparatorBuilder())
            .addActionRowComponents(buttonRow);
    }

    if (note) {
        container
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(note));
    }

    container
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(footer());

    return container;
}

function buildButtonRow(enabled) {
    const enableButton = new ButtonBuilder()
        .setCustomId('247_enable')
        .setLabel('Enable')
        .setStyle(ButtonStyle.Success)
        .setDisabled(enabled);

    const disableButton = new ButtonBuilder()
        .setCustomId('247_disable')
        .setLabel('Disable')
        .setStyle(ButtonStyle.Danger)
        .setDisabled(!enabled);

    return new ActionRowBuilder().addComponents(enableButton, disableButton);
}

module.exports = {
    name: '247',
    category: 'Config',
    aliases: ['24/7', 'alwayson'],
    description: 'Enable or disable 24/7 mode to keep the bot in voice channel',
    cooldown: 5,
    inVoiceChannel: true,
    slashOptions: [
        {
            name: "action",
            description: "Enable or disable 24/7 mode",
            type: 3,
            required: true,
            choices: [
                { name: "Enable", value: "enable" },
                { name: "Disable", value: "disable" }
            ]
        }
    ],

    async slashExecute(interaction, client) {
        const action = interaction.options.getString("action");

        const interactionWrapper = {
            guild: interaction.guild,
            channel: interaction.channel,
            author: interaction.user,
            member: interaction.member,
            reply: async (options) => {
                try {
                    if (interaction.deferred || interaction.replied) {
                        return await interaction.editReply(options);
                    } else {
                        return await interaction.reply(options);
                    }
                } catch (e) {
                    if (interaction.replied || interaction.deferred) {
                        return await interaction.followUp(options).catch(() => {});
                    }
                }
            },
        };

        const args = [action];
        return this.execute(interactionWrapper, args, client, client.prefix);
    },

    async execute(message, args, client, prefix) {
        const safeReply = async (options) => {
            options.allowedMentions = { repliedUser: false, parse: [] };
            try {
                return await message.reply(options);
            } catch (error) {
                return await message.channel.send(options).catch(() => {});
            }
        };

        try {
            const voiceChannel = message.member.voice.channel;
            if (!voiceChannel) {
                const container = buildNoticeContainer(
                    'Voice Channel Required',
                    'You need to be in a voice channel to use this command.',
                    message.author.username
                );

                return safeReply({
                    components: [container],
                    flags: MessageFlags.IsComponentsV2
                });
            }

            const player = client.manager.players.get(message.guild.id);
            if (player && player.voiceId) {
                if (voiceChannel.id !== player.voiceId) {
                    const container = buildNoticeContainer(
                        'Voice Channel Mismatch',
                        `You need to be in <#${player.voiceId}> with me to use this command.`,
                        message.author.username
                    );

                    return safeReply({
                        components: [container],
                        flags: MessageFlags.IsComponentsV2
                    });
                }
            }

            const action = args[0]?.toLowerCase();

            if (action === 'enable') {
                client.db.twofourseven.set(message.guild.id, {
                    textId: message.channel.id,
                    voiceId: voiceChannel.id
                });

                let currentPlayer = client.manager.players.get(message.guild.id);
                if (!currentPlayer) {
                    currentPlayer = await client.manager.createPlayer({
                        guildId: message.guild.id,
                        voiceId: voiceChannel.id,
                        textId: message.channel.id,
                        deaf: true,
                        volume: 80
                    });
                }

                const container = buildStatusContainer({
                    requestedBy: message.author.username,
                    enabled: true,
                    voiceId: voiceChannel.id,
                    textId: message.channel.id
                });

                return safeReply({
                    components: [container],
                    flags: MessageFlags.IsComponentsV2
                });

            } else if (action === 'disable') {
                client.db.twofourseven.delete(message.guild.id);

                const container = buildStatusContainer({
                    requestedBy: message.author.username,
                    enabled: false
                });

                return safeReply({
                    components: [container],
                    flags: MessageFlags.IsComponentsV2
                });
            }

            const current247 = client.db.twofourseven.get(message.guild.id);
            const is247Enabled = !!current247;

            const buttonRow = buildButtonRow(is247Enabled);

            const container = buildStatusContainer({
                requestedBy: message.author.username,
                enabled: is247Enabled,
                voiceId: current247?.voiceId,
                textId: current247?.textId,
                buttonRow
            });

            const response = await safeReply({
                components: [container],
                flags: MessageFlags.IsComponentsV2
            });

            if (!response) return;

            const collector = response.createMessageComponentCollector({
                componentType: ComponentType.Button,
                max: 1,
                time: 60000,
                filter: (interaction) => interaction.user.id === message.author.id
            });

            collector.on('collect', async (interaction) => {
                try {
                    const member = await message.guild.members.fetch(interaction.user.id);
                    if (!member.voice.channel) {
                        const errorContainer = buildNoticeContainer(
                            'Voice Channel Required',
                            'You need to be in a voice channel to use this.',
                            interaction.user.username
                        );

                        return interaction.reply({
                            components: [errorContainer],
                            flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
                            allowedMentions: { parse: [] }
                        });
                    }

                    const currentVoiceChannel = member.voice.channel;

                    if (interaction.customId === '247_enable') {
                        client.db.twofourseven.set(message.guild.id, {
                            textId: message.channel.id,
                            voiceId: currentVoiceChannel.id
                        });

                        let player = client.manager.players.get(message.guild.id);
                        if (!player) {
                            player = await client.manager.createPlayer({
                                guildId: message.guild.id,
                                voiceId: currentVoiceChannel.id,
                                textId: message.channel.id,
                                deaf: true,
                                volume: 80
                            });
                        }

                        const successContainer = buildStatusContainer({
                            requestedBy: interaction.user.username,
                            enabled: true,
                            voiceId: currentVoiceChannel.id,
                            textId: message.channel.id
                        });

                        await interaction.update({
                            components: [successContainer],
                            flags: MessageFlags.IsComponentsV2,
                            allowedMentions: { parse: [] }
                        }).catch(() => {});

                    } else if (interaction.customId === '247_disable') {
                        client.db.twofourseven.delete(message.guild.id);

                        const successContainer = buildStatusContainer({
                            requestedBy: interaction.user.username,
                            enabled: false
                        });

                        await interaction.update({
                            components: [successContainer],
                            flags: MessageFlags.IsComponentsV2,
                            allowedMentions: { parse: [] }
                        }).catch(() => {});
                    }

                } catch (error) {
                    console.error('Error in 247 button interaction:', error);

                    const errorContainer = buildNoticeContainer(
                        'Something Went Wrong',
                        'An error occurred while updating 24/7 mode. Please try again.',
                        interaction.user.username
                    );

                    await interaction.reply({
                        components: [errorContainer],
                        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
                        allowedMentions: { parse: [] }
                    }).catch(() => {});
                }
            });

            collector.on('end', async (collected, reason) => {
                if (reason === 'time' && collected.size === 0) {
                    const timeoutContainer = buildStatusContainer({
                        requestedBy: message.author.username,
                        enabled: is247Enabled,
                        voiceId: current247?.voiceId,
                        textId: current247?.textId,
                        note: `-# This menu has timed out.`
                    });

                    response.edit({
                        components: [timeoutContainer],
                        flags: MessageFlags.IsComponentsV2,
                        allowedMentions: { parse: [] }
                    }).catch(() => {});
                }
            });

        } catch (error) {
            console.error('Error in 247 command:', error);

            const errorContainer = buildNoticeContainer(
                'Something Went Wrong',
                'An error occurred while loading 24/7 settings. Please try again later.',
                message.author.username
            );

            return safeReply({
                components: [errorContainer],
                flags: MessageFlags.IsComponentsV2
            });
        }
    }
};
