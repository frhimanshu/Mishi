const {
    MessageFlags,
    PermissionsBitField,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Join Voice Channel\n-# Requested by **${requestedBy}**`);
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
    name: "join",
    aliases: ["j"],
    category: "Music",
    cooldown: 3,
    description: "Join voice channel",
    args: false,
    usage: "",
    userPrams: [],
    botPrams: ["EMBED_LINKS"],
    owner: false,
    player: false,
    inVoiceChannel: true,
    sameVoiceChannel: false,
    slashOptions: [],

    async slashExecute(interaction, client) {
        const requestedBy = interaction.user.username;

        if (!interaction.member.voice.channel) {
            return interaction.reply({
                components: [buildContainer(`> You must be in a voice channel to use this command.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        }

        const { channel } = interaction.member.voice;
        const player = client.manager.players.get(interaction.guild.id);

        if (player) {
            return interaction.reply({
                components: [buildContainer(`> I'm already connected to <#${player.voiceId}>`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        }

        if (!interaction.guild.members.me.permissions.has(PermissionsBitField.resolve(["Speak", "Connect"]))) {
            return interaction.reply({
                components: [buildContainer(`> I don't have enough permissions to execute this command. Please grant me \`Connect\` or \`Speak\`.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        }

        await client.manager.createPlayer({
            guildId: interaction.guild.id,
            voiceId: interaction.member.voice.channel.id,
            textId: interaction.channel.id,
            volume: 100,
            deaf: true,
            mute: false,
        });

        const body = `> Joined <#${channel.id}> and bound to <#${interaction.channel.id}>`;

        return interaction.reply({
            components: [buildContainer(body, requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { parse: [] }
        });
    },

    async execute(message, args, client, prefix) {
        const requestedBy = message.author.username;

        if (!message.guild.members.me.permissionsIn(message.channel).has(PermissionsBitField.Flags.SendMessages)) {
            try {
                await message.author.send({
                    content: `I don't have permission to send messages in <#${message.channel.id}> in **${message.guild.name}**`
                });
            } catch (e) { }
            return;
        }

        const { channel } = message.member.voice;
        const player = client.manager.players.get(message.guild.id);

        if (player) {
            return message.channel.send({
                components: [buildContainer(`> I'm already connected to <#${player.voiceId}>`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        }

        if (
            !message.guild.members.me.permissions.has(
                PermissionsBitField.resolve(["Speak", "Connect"]),
            )
        ) {
            return message.channel.send({
                components: [buildContainer(`> I don't have enough permissions to execute this command. Please grant me \`Connect\` or \`Speak\`.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { parse: [] }
            });
        }

        await client.manager.createPlayer({
            guildId: message.guild.id,
            voiceId: message.member.voice.channel.id,
            textId: message.channel.id,
            volume: 100,
            deaf: true,
            mute: false,
        });

        const body = `> I Joined <#${channel.id}> and bound to <#${message.channel.id}>`;

        return message.reply({
            components: [buildContainer(body, requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    },
};
