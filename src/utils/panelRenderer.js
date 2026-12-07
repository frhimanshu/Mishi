const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    TextDisplayBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    SeparatorBuilder
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function loopLabel(mode) {
    if (mode === "track") return "Loop: Track";
    if (mode === "queue") return "Loop: Queue";
    return "Loop: Off";
}

function buildHeaderSection(guild, statusText) {
    const name = guild?.name || "Music Panel";
    const iconUrl = guild?.iconURL?.({ extension: "png", size: 128 }) || null;
    const text = new TextDisplayBuilder().setContent(`### ${name}\n${statusText}`);
    if (!iconUrl) return text;
    return new SectionBuilder().addTextDisplayComponents(text).setThumbnailAccessory(new ThumbnailBuilder().setURL(iconUrl));
}

function buildButtonRows({ disabled = false, paused = false, loopMode = "none" } = {}) {
    return [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("panel_pause").setLabel(paused ? "Resume" : "Pause").setStyle(paused ? ButtonStyle.Success : ButtonStyle.Secondary).setDisabled(disabled),
        new ButtonBuilder().setCustomId("panel_skip").setLabel("Skip").setStyle(ButtonStyle.Secondary).setDisabled(disabled),
        new ButtonBuilder().setCustomId("panel_stop").setLabel("Stop").setStyle(ButtonStyle.Danger).setDisabled(disabled),
        new ButtonBuilder().setCustomId("panel_queue").setLabel("Queue").setStyle(ButtonStyle.Secondary).setDisabled(disabled),
        new ButtonBuilder().setCustomId("panel_loop").setLabel(loopLabel(loopMode)).setStyle(loopMode !== "none" ? ButtonStyle.Primary : ButtonStyle.Secondary).setDisabled(disabled)
    )];
}

function buildIdleContainer(guild) {
    const header = buildHeaderSection(guild, "-# Music is ready when you are");
    const [row] = buildButtonRows({ disabled: true });
    const container = new ContainerBuilder().setAccentColor(PINK);
    if (header instanceof SectionBuilder) container.addSectionComponents(header);
    else container.addTextDisplayComponents(header);
    return container
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent("**Nothing is playing right now.**\nJoin a voice channel and type a song name here to request music."))
        .addSeparatorComponents(new SeparatorBuilder())
        .addActionRowComponents(row)
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

function formatDuration(ms) {
    if (ms == null || !Number.isFinite(Number(ms)) || Number(ms) <= 0) return "Live";
    const total = Math.floor(Number(ms) / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

function buildPlayingContainer(guild, track, player) {
    if (!track) return buildIdleContainer(guild);
    const header = buildHeaderSection(guild, player?.paused ? "-# Playback paused" : "-# Now playing");
    const requester = track.requester?.username || track.requester?.globalName || (track.requester?.id ? `<@${track.requester.id}>` : "Mishi");
    const body = new TextDisplayBuilder().setContent(
        `**[${track.title || "Unknown track"}](${track.uri || "https://discord.com"})**\n` +
        `-# ${track.author || "Unknown artist"} · \`${formatDuration(track.length)}\`\n` +
        `-# Requested by ${requester}`
    );
    const trackSection = new SectionBuilder().addTextDisplayComponents(body);
    const thumbnail = track.thumbnail || track.artworkUrl;
    if (thumbnail) {
        try { trackSection.setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnail)); } catch {}
    }
    const [row] = buildButtonRows({ paused: !!player?.paused, loopMode: player?.loop || "none" });
    const container = new ContainerBuilder().setAccentColor(PINK);
    if (header instanceof SectionBuilder) container.addSectionComponents(header);
    else container.addTextDisplayComponents(header);
    return container
        .addSeparatorComponents(new SeparatorBuilder())
        .addSectionComponents(trackSection)
        .addSeparatorComponents(new SeparatorBuilder())
        .addActionRowComponents(row)
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

module.exports = { buildIdleContainer, buildPlayingContainer, buildButtonRows, formatDuration };
