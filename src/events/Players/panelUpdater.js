const { MessageFlags } = require("discord.js");
const { buildIdleContainer, buildPlayingContainer } = require("../../utils/panelRenderer");

async function getPanelMessage(client, guildId) {
    const panel = client.db.panels.get(guildId);
    if (!panel) return null;
    const channel = await client.channels.fetch(panel.channelId).catch(() => null);
    if (!channel?.isTextBased?.()) return null;
    return channel.messages.fetch(panel.messageId).catch(() => null);
}

async function updatePanel(client, player, track) {
    if (!player?.guildId) return;
    const msg = await getPanelMessage(client, player.guildId);
    if (!msg) return;
    const guild = client.guilds.cache.get(player.guildId) || msg.guild;
    const current = track || player.queue?.current;
    await msg.edit({
        components: [current ? buildPlayingContainer(guild, current, player) : buildIdleContainer(guild)],
        flags: MessageFlags.IsComponentsV2
    }).catch(err => console.error("[Panel Updater] Failed to update panel:", err.message));
}

async function idlePanel(client, guildId) {
    const msg = await getPanelMessage(client, guildId);
    if (!msg) return;
    const guild = client.guilds.cache.get(guildId) || msg.guild;
    await msg.edit({
        components: [buildIdleContainer(guild)],
        flags: MessageFlags.IsComponentsV2
    }).catch(() => {});
}

module.exports = { updatePanel, idlePanel };
