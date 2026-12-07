const { updatePanel } = require("./panelUpdater");

module.exports = {
    name: "playerUpdate",
    run: async (client, player) => {
        if (client.voiceHealthMonitor && player.playing) {
            client.voiceHealthMonitor.updateActivity(player.guildId);
        }
        if (player.queue?.current) {
            await updatePanel(client, player);
        }
    }
};
