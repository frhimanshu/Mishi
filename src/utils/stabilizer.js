const AudioStabilizer = require("./AudioStabilizer");

const ENABLED = true;
const LABEL = "Stabilizer";

async function applyStabilizer(client, player) {
  if (!ENABLED || !player) return false;

  for (let attempt = 0; attempt < 2; attempt++) {
    const applied = await AudioStabilizer.apply(player);

    if (applied) {
      player.currentFilter = LABEL;
      return true;
    }

    if (attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  client.logger.log(
    `Stabilizer | Could not apply | Guild: ${player.guildId}`,
    "warn"
  );

  return false;
}

module.exports = { ENABLED, LABEL, applyStabilizer };
