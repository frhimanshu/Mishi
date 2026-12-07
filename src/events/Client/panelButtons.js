const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");
const { buildIdleContainer, buildPlayingContainer } = require("../../utils/panelRenderer");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;
const IDS = ["panel_pause", "panel_skip", "panel_stop", "panel_queue", "panel_loop"];

function notice(body) {
    return {
        components: [new ContainerBuilder().setAccentColor(PINK)
            .addTextDisplayComponents(new TextDisplayBuilder().setContent("### Music Panel"))
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT))],
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
    };
}

async function refresh(client, interaction, player) {
    const panel = client.db.panels.get(interaction.guildId);
    if (!panel) return;
    const channel = await client.channels.fetch(panel.channelId).catch(() => null);
    if (!channel?.isTextBased?.()) return;
    const msg = await channel.messages.fetch(panel.messageId).catch(() => null);
    if (!msg) return;
    const guild = interaction.guild;
    const track = player?.queue?.current;
    await msg.edit({
        components: [track ? buildPlayingContainer(guild, track, player) : buildIdleContainer(guild)],
        flags: MessageFlags.IsComponentsV2
    }).catch(() => {});
}

module.exports = (client) => {
    if (client._mishiPanelButtonsLoaded) return;
    client._mishiPanelButtonsLoaded = true;

    client.on("interactionCreate", async interaction => {
        if (!interaction.isButton() || !IDS.includes(interaction.customId)) return;
        if (!interaction.guild || !interaction.member) return interaction.reply(notice("These controls only work inside a server."));
        const player = client.manager?.players?.get(interaction.guildId);
        if (!player) return interaction.reply(notice("Nothing is playing right now."));
        const voice = interaction.member.voice?.channel;
        if (!voice) return interaction.reply(notice("Join a voice channel before using these controls."));
        if (voice.id !== player.voiceId) return interaction.reply(notice("Join the same voice channel as Mishi to use these controls."));

        try {
            if (interaction.customId === "panel_pause") {
                const paused = !player.paused;
                await player.pause(paused);
                await interaction.reply(notice(paused ? "Playback paused." : "Playback resumed."));
            } else if (interaction.customId === "panel_skip") {
                if (!player.queue?.current) return interaction.reply(notice("There is no current track to skip."));
                await player.skip();
                await interaction.reply(notice("Skipped the current track."));
            } else if (interaction.customId === "panel_stop") {
                const is247 = client.db.twofourseven?.get(interaction.guildId);
                if (is247) {
                    player.queue.clear();
                    if (player.queue.current) await player.seek(player.queue.current.length);
                    await interaction.reply(notice("Playback stopped and the queue was cleared."));
                } else {
                    await interaction.reply(notice("Playback stopped."));
                    await player.destroy();
                }
            } else if (interaction.customId === "panel_loop") {
                const current = player.loop || "none";
                const next = current === "none" ? "track" : current === "track" ? "queue" : "none";
                await player.setLoop(next);
                await interaction.reply(notice(`Loop is now **${next === "none" ? "off" : next}**.`));
            } else if (interaction.customId === "panel_queue") {
                const queue = player.queue?.slice?.(0, 10) || [];
                if (!queue.length) return interaction.reply(notice("The queue is empty."));
                const lines = queue.map((track, i) => `**${i + 1}.** [${track.title || "Unknown track"}](${track.uri || "https://discord.com"})`);
                const extra = Math.max(0, (player.queue.length || 0) - queue.length);
                if (extra) lines.push(`-# And ${extra} more track${extra === 1 ? "" : "s"}.`);
                await interaction.reply(notice(lines.join("\n")));
            }
            await refresh(client, interaction, player);
        } catch (error) {
            console.error("[Mishi Panel Button]", error);
            const payload = notice("Something went wrong while handling that control.");
            if (interaction.replied || interaction.deferred) await interaction.followUp(payload).catch(() => {});
            else await interaction.reply(payload).catch(() => {});
        }
    });
};
