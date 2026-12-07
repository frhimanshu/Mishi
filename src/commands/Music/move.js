const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags,
    PermissionsBitField
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Move\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

module.exports = {
    name: "move",
    aliases: ["mv"],
    category: "Music",
    description: "Move the bot to your current voice channel",
    args: false,
    usage: "",
    userPrams: [],
    botPrams: ["EmbedLinks"],
    owner: false,
    player: false,
    inVoiceChannel: true,
    sameVoiceChannel: false,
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

    async execute(message, args, client, prefix) {
        const requestedBy = message.author.username;
        const player = client.manager.players.get(message.guild.id);
        const { channel } = message.member.voice;

        if (!player) {
            if (!message.guild.members.me.permissions.has(PermissionsBitField.resolve(["Speak", "Connect"]))) {
                return message.reply({
                    components: [buildContainer(`> I don't have enough permissions to execute this command. Please grant me \`Connect\` or \`Speak\`.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }

            try {
                await client.manager.createPlayer({
                    guildId: message.guild.id,
                    voiceId: channel.id,
                    textId: message.channel.id,
                    volume: 100,
                    deaf: true,
                    mute: false,
                });

                const body = `> Joined <#${channel.id}> and bound to <#${message.channel.id}>`;

                return message.reply({
                    components: [buildContainer(body, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });

            } catch (error) {
                console.error(error);

                return message.reply({
                    components: [buildContainer(`> An error occurred while joining the channel.`, requestedBy)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { repliedUser: false, parse: [] }
                });
            }
        }

        if (player.voiceId === channel.id) {
            return message.reply({
                components: [buildContainer(`> I am already in your voice channel.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        try {
            const previousChannelId = player.voiceId;
            player.setVoiceChannel(channel.id);

            const twoFourSeven = client.db.twofourseven.get(message.guild.id);
            let is247Updated = false;

            if (twoFourSeven) {
                client.db.twofourseven.set(message.guild.id, { voiceId: channel.id, textId: message.channel.id });
                is247Updated = true;
            }

            const body =
                `> **Moved:** <#${previousChannelId}> → <#${channel.id}>` +
                (is247Updated ? `\n> 24/7 mode has been updated to this channel.` : ``);

            return message.reply({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });

        } catch (error) {
            console.error(error);

            return message.reply({
                components: [buildContainer(`> An error occurred while moving.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }
    },
};
