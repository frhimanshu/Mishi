const {
    ActionRowBuilder,
    StringSelectMenuBuilder,
    MessageFlags,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder
} = require('discord.js');

const AudioStabilizer = require("../../utils/AudioStabilizer");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

const FILTER_OPTIONS = [
    { label: "Reset Filters", value: "clear", description: "Removes every active filter, including the stabilizer" },
    { label: "Stabilizer", value: "stabilizer_but", description: "Balanced, stable sound (default)" },
    { label: "8D Audio", value: "8d_but", description: "Rotating, spatial audio effect" },
    { label: "BassBoost", value: "bass_but", description: "Boosts low-end frequencies" },
    { label: "Deep Bass", value: "deepbass_but", description: "Heavier, more intense bass boost" },
    { label: "Treble Boost", value: "treble_but", description: "Boosts high-end frequencies" },
    { label: "NightCore", value: "night_but", description: "Faster, higher pitched playback" },
    { label: "Daycore", value: "daycore_but", description: "Slower, lower pitched playback" },
    { label: "Slowed + Reverb", value: "slowed_but", description: "Slowed tempo with an echoing reverb" },
    { label: "Vaporwave", value: "vapo_but", description: "Slowed, dreamy, tremolo-heavy sound" },
    { label: "Chipmunk", value: "chipmunk_but", description: "Fast, high pitched playback" },
    { label: "Karaoke", value: "karaoke_but", description: "Reduces vocals in the track" },
    { label: "Soft", value: "soft_but", description: "Smooths out sharp high frequencies" },
    { label: "China", value: "china_but", description: "Pitched-up, tempo shifted sound" },
    { label: "Vibrato", value: "vibrato_but", description: "Adds a wavering pitch effect" }
];

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Sound Filters\n-# Requested by **${requestedBy}**`);
}

function buildSelectRow() {
    const selectMenu = new StringSelectMenuBuilder()
        .setCustomId("disable_h")
        .setPlaceholder("Select a filter to apply")
        .addOptions(FILTER_OPTIONS);

    return new ActionRowBuilder().addComponents(selectMenu);
}

function buildFilterContainer(currentFilter, requestedBy, includeSelect = true) {
    const container = new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`> **Current Filter:** \`${currentFilter}\``));

    if (includeSelect) {
        container
            .addSeparatorComponents(new SeparatorBuilder())
            .addActionRowComponents(buildSelectRow());
    }

    container
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

    return container;
}

function buildNoticeContainer(body, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

module.exports = {
    name: "filter",
    category: "Music",
    aliases: ["eq", "filters"],
    cooldown: 3,
    description: "Sets the bot's sound filter.",
    args: false,
    usage: "",
    userPerms: [],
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

        if (!player.queue.current) {
            const container = buildNoticeContainer(`> There is no song currently playing.`, requestedBy);

            return message.reply({
                components: [container],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const currentFilter = player.currentFilter || "None";
        const container = buildFilterContainer(currentFilter, requestedBy);

        const eq = await message.reply({
            components: [container],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });

        const collector = eq.createMessageComponentCollector({
            filter: (i) => {
                if (message.author.id === i.user.id) return true;

                const errorContainer = buildNoticeContainer(
                    `> That's not your session. Use \`${prefix}filter\` to create your own.`,
                    i.user.username
                );

                i.reply({
                    components: [errorContainer],
                    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                });
                return false;
            },
            time: 100000,
            idle: 30000,
        });

        collector.on("collect", async (i) => {
            if (!i.isStringSelectMenu()) return;

            const value = i.values[0];
            let filterName = i.component.options.find(o => o.value === value)?.label || "Unknown Filter";

            switch (value) {
                case "clear":
                    await player.shoukaku.clearFilters();
                    filterName = "None";
                    break;
                case "stabilizer_but":
                    await AudioStabilizer.apply(player);
                    break;
                case "8d_but":
                    await player.shoukaku.setFilters({ rotation: { rotationHz: 0.2 } });
                    break;
                case "bass_but":
                    await player.shoukaku.setFilters({ equalizer: [{ band: 0, gain: 0.3 }, { band: 1, gain: 0.25 }, { band: 2, gain: 0.2 }, { band: 3, gain: 0.1 }] });
                    break;
                case "deepbass_but":
                    await player.shoukaku.setFilters({ equalizer: [{ band: 0, gain: 0.6 }, { band: 1, gain: 0.5 }, { band: 2, gain: 0.4 }, { band: 3, gain: 0.3 }, { band: 4, gain: 0.2 }] });
                    break;
                case "treble_but":
                    await player.shoukaku.setFilters({ equalizer: [{ band: 10, gain: 0.3 }, { band: 11, gain: 0.35 }, { band: 12, gain: 0.4 }, { band: 13, gain: 0.45 }] });
                    break;
                case "night_but":
                    await player.shoukaku.setFilters({ timescale: { speed: 1.15, pitch: 1.2, rate: 1.0 } });
                    break;
                case "daycore_but":
                    await player.shoukaku.setFilters({ timescale: { speed: 0.85, pitch: 0.85, rate: 1.0 } });
                    break;
                case "slowed_but":
                    await player.shoukaku.setFilters({ timescale: { speed: 0.88, pitch: 0.9 }, reverb: { roomSize: 0.7, damping: 0.5, wet: 0.33, dry: 0.4 } });
                    break;
                case "vapo_but":
                    await player.shoukaku.setFilters({ timescale: { speed: 0.8, pitch: 0.8 }, tremolo: { depth: 0.3, frequency: 10 } });
                    break;
                case "chipmunk_but":
                    await player.shoukaku.setFilters({ timescale: { speed: 1.3, pitch: 1.3, rate: 1.0 } });
                    break;
                case "karaoke_but":
                    await player.shoukaku.setFilters({ karaoke: { level: 1.0, monoLevel: 1.0, filterBand: 220.0, filterWidth: 100.0 } });
                    break;
                case "soft_but":
                    await player.shoukaku.setFilters({ lowPass: { smoothing: 20.0 } });
                    break;
                case "china_but":
                    await player.shoukaku.setFilters({ timescale: { speed: 0.75, pitch: 1.25, rate: 1.25 } });
                    break;
                case "vibrato_but":
                    await player.shoukaku.setFilters({ vibrato: { frequency: 4.0, depth: 0.75 } });
                    break;
            }

            player.currentFilter = filterName;

            const updatedContainer = buildFilterContainer(filterName, i.user.username);

            await eq.edit({
                components: [updatedContainer],
                flags: MessageFlags.IsComponentsV2
            });
            await i.deferUpdate();
        });

        collector.on("end", async () => {
            if (!eq.deleted) {
                await eq.delete().catch(() => {});
            }
        });
    },
};
