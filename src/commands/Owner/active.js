const {
    MessageFlags,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    TextDisplayBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    SeparatorBuilder
} = require("discord.js");

const PAGE_SIZE = 5;
const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

module.exports = {
    name: "active",
    category: "Owner",
    description: "Display currently active music players",
    aliases: ["playing", "act"],
    owner: true,

    async execute(message, args, client, prefix) {
        if (!client.owners.includes(message.author.id)) return;

        const players = Array.from(client.manager.players.values()).filter(
            player => player.playing || player.paused
        );

        if (!players.length) {
            const container = new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `### Active Players\n-# Currently active music sessions`
                    )
                )
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `> There are currently no active music players.`
                    )
                )
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(FOOTER_TEXT)
                );

            return message.reply({
                components: [container],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: {
                    repliedUser: false,
                    parse: []
                }
            });
        }

        const totalPages = Math.ceil(players.length / PAGE_SIZE);
        let currentPage = 0;

        const createContainer = (page, disableButtons = false) => {
            const start = page * PAGE_SIZE;
            const currentPlayers = players.slice(start, start + PAGE_SIZE);

            const container = new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `### Active Players\n-# ${players.length.toLocaleString()} active music session${players.length === 1 ? "" : "s"}`
                    )
                )
                .addSeparatorComponents(new SeparatorBuilder());

            for (let i = 0; i < currentPlayers.length; i++) {
                const player = currentPlayers[i];
                const guild = client.guilds.cache.get(player.guildId);
                const track = player.queue?.current;
                const position = start + i + 1;

                const guildName = guild?.name || "Unknown Server";
                const guildId = player.guildId || "Unknown";
                const trackTitle = track?.title || "Nothing playing";
                const trackDisplay = track?.uri
                    ? `[${trackTitle.substring(0, 60)}](${track.uri})`
                    : trackTitle.substring(0, 60);

                let listeners = 0;

                try {
                    listeners = guild?.members?.me?.voice?.channel?.members
                        ?.filter(member => !member.user.bot)?.size || 0;
                } catch {}

                const status = player.paused ? "Paused" : "Playing";

                const section = new SectionBuilder()
                    .addTextDisplayComponents(
                        new TextDisplayBuilder().setContent(
                            `**${position}. ${guildName}**\n` +
                            `> **Track:** ${trackDisplay}\n` +
                            `> **Status:** ${status}\n` +
                            `> **Listeners:** \`${listeners}\`\n` +
                            `> **Guild ID:** \`${guildId}\``
                        )
                    );

                const icon = guild?.iconURL({
                    extension: "png",
                    size: 128
                });

                if (icon) {
                    section.setThumbnailAccessory(
                        new ThumbnailBuilder().setURL(icon)
                    );
                }

                container
                    .addSectionComponents(section)
                    .addSeparatorComponents(new SeparatorBuilder());
            }

            if (totalPages > 1) {
                const previous = new ButtonBuilder()
                    .setCustomId(`active_prev_${message.id}`)
                    .setLabel("Previous")
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(disableButtons || page === 0);

                const indicator = new ButtonBuilder()
                    .setCustomId(`active_page_${message.id}`)
                    .setLabel(`Page ${page + 1} / ${totalPages}`)
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(true);

                const next = new ButtonBuilder()
                    .setCustomId(`active_next_${message.id}`)
                    .setLabel("Next")
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(disableButtons || page === totalPages - 1);

                const close = new ButtonBuilder()
                    .setCustomId(`active_close_${message.id}`)
                    .setLabel("Close")
                    .setStyle(ButtonStyle.Danger)
                    .setDisabled(disableButtons);

                container.addActionRowComponents(
                    new ActionRowBuilder().addComponents(
                        previous,
                        indicator,
                        next,
                        close
                    )
                );
            }

            return container
                .addSeparatorComponents(new SeparatorBuilder())
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        totalPages > 1
                            ? `-# Page ${page + 1} / ${totalPages}\n${FOOTER_TEXT}`
                            : FOOTER_TEXT
                    )
                );
        };

        const msg = await message.reply({
            components: [createContainer(currentPage)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: {
                repliedUser: false,
                parse: []
            }
        });

        if (totalPages <= 1) return;

        const collector = msg.createMessageComponentCollector({
            time: 300000
        });

        collector.on("collect", async interaction => {
            if (interaction.user.id !== message.author.id) {
                const denied = new ContainerBuilder().setAccentColor(PINK)
                    .addTextDisplayComponents(
                        new TextDisplayBuilder().setContent(
                            `### Access Denied\n> You cannot interact with this session.`
                        )
                    )
                    .addSeparatorComponents(new SeparatorBuilder())
                    .addTextDisplayComponents(
                        new TextDisplayBuilder().setContent(FOOTER_TEXT)
                    );

                return interaction.reply({
                    components: [denied],
                    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                    allowedMentions: {
                        repliedUser: false,
                        parse: []
                    }
                });
            }

            if (interaction.customId === `active_close_${message.id}`) {
                collector.stop("closed");
                return interaction.message.delete().catch(() => {});
            }

            if (interaction.customId === `active_prev_${message.id}`) {
                currentPage = Math.max(0, currentPage - 1);
            }

            if (interaction.customId === `active_next_${message.id}`) {
                currentPage = Math.min(totalPages - 1, currentPage + 1);
            }

            await interaction.update({
                components: [createContainer(currentPage)],
                flags: MessageFlags.IsComponentsV2
            }).catch(() => {});
        });

        collector.on("end", async () => {
            await msg.edit({
                components: [createContainer(currentPage, true)],
                flags: MessageFlags.IsComponentsV2
            }).catch(() => {});
        });
    }
};