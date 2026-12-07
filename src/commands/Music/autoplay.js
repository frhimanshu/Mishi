const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

module.exports = {
    name: "autoplay",
    aliases: ["ap", "auto"],
    category: "Music",
    cooldown: 3,
    description: "Toggle autoplay mode",
    botPrams: ["EmbedLinks"],
    player: true,
    inVoiceChannel: true,
    sameVoiceChannel: true,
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

        const currentStatus = player.data.get("autoplay") || false;
        const newStatus = !currentStatus;
        player.data.set("autoplay", newStatus);

        const body = new TextDisplayBuilder()
            .setContent(
                `> **Status:** \`${newStatus ? "Enabled" : "Disabled"}\`\n` +
                `> ${newStatus
                    ? "I'll automatically queue similar tracks once the queue runs out."
                    : "I'll stop the player once the queue runs out."}`
            );

        const container = new ContainerBuilder().setAccentColor(PINK)
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### Autoplay\n-# Requested by **${requestedBy}**`))
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(body)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

        return message.reply({
            components: [container],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    },
};
