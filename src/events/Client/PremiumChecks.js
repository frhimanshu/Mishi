const { notifyNoPrefixExpired } = require("../../utils/accessNotifier");

const cleanExpiredPermissions = async (client) => {
  try {
    const now = new Date().toISOString();

    const expiredNoprefix = client.db.noprefix.findExpired(now);

    if (expiredNoprefix.length === 0) {
      return;
    }

    const expiredAtByUser = new Map();

    for (const entry of expiredNoprefix) {
      client.db.noprefix.delete(entry.id);
      expiredAtByUser.set(entry.userId, entry.expiresAt);
      client.logger.log(
        `No-Prefix | Expired access removed | User: ${entry.userId}${entry.guildId ? ` | Guild: ${entry.guildId}` : ""}`,
        "log"
      );
    }

    for (const [userId, expiredAt] of expiredAtByUser) {
      await notifyNoPrefixExpired(client, userId, { expiredAt });
    }
  } catch (error) {
    client.logger.log(
      `No-Prefix | Cleanup failed | ${error.stack || error.message}`,
      "error"
    );
  }
};


let cleanupInitialized = false;

const initializeCleanup = (client) => {
  if (!client) {
    console.error("No-Prefix | Discord client is required to initialize the cleanup handler");
    return;
  }

  if (cleanupInitialized) {
    return;
  }

  cleanupInitialized = true;
  setInterval(() => cleanExpiredPermissions(client), 60 * 1000);
  client.logger.log("No-Prefix | Cleanup handler initialized", "ready");
};

module.exports = initializeCleanup;
