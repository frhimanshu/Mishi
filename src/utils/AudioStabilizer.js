const logger = require("./logger");

class AudioStabilizer {
  static getStabilizerEQ() {
    return [
      { band: 0, gain: -0.15 },
      { band: 1, gain: -0.10 },
      { band: 2, gain: -0.05 },
      { band: 5, gain: -0.03 },
      { band: 6, gain: -0.04 },
      { band: 7, gain: -0.02 },
      { band: 11, gain: -0.03 },
      { band: 12, gain: -0.06 },
      { band: 13, gain: -0.05 },
      { band: 14, gain: -0.08 }
    ];
  }

  static async apply(player) {
    if (!player) return false;

    try {
      const shoukaku = player.shoukaku || player;

      if (typeof shoukaku?.setFilters === "function") {
        await shoukaku.setFilters({
          equalizer: this.getStabilizerEQ(),
          volume: 0.85,
        });
        if (typeof player.data?.set === "function") {
          player.data.set("stabilizer", true);
        }
        return true;
      }

      return false;
    } catch (error) {
      logger.log(`Stabilizer | Failed to apply | ${error?.message || error}`, "error");
      return false;
    }
  }

  static async disable(player) {
    if (!player) return false;

    try {
      const shoukaku = player.shoukaku || player;

      if (typeof shoukaku?.clearFilters === "function") {
        await shoukaku.clearFilters();
        if (typeof player.data?.set === "function") {
          player.data.set("stabilizer", false);
        }
        return true;
      }

      if (typeof shoukaku?.setFilters === "function") {
        await shoukaku.setFilters({
          equalizer: [],
          karaoke: null,
          timescale: null,
          tremolo: null,
          vibrato: null,
          rotation: null,
          distortion: null,
          channelMix: null,
          lowPass: null,
          volume: 1.0,
        });
        if (typeof player.data?.set === "function") {
          player.data.set("stabilizer", false);
        }
        return true;
      }

      return false;
    } catch (error) {
      logger.log(`Stabilizer | Failed to disable | ${error?.message || error}`, "error");
      return false;
    }
  }

  static isStabilized(player) {
    return Boolean(player?.data?.get?.("stabilizer"));
  }

  static async applyCrystalClear(player) {
    return this.apply(player);
  }
}

module.exports = AudioStabilizer;
module.exports.AudioStabilizer = AudioStabilizer;
