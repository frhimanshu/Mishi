const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  EmbedBuilder,
  WebhookClient,
  MessageFlags
} = require("discord.js");

const PINK = 0xfce0e5;

const CONFIG = {
  window: 10000,
  userLimit: 8,
  guildLimit: 70,
  globalLimit: 500,
  autocompleteLimit: 30,
  lockdownMs: 60000,
  lockdownFactor: 0.5,
  weights: { command: 1, component: 0.5, modal: 1 },
  duplicateWindow: 4000,
  duplicateFree: 2,
  penaltyLadder: [15000, 60000, 300000, 1800000, 7200000],
  strikeDecay: 30 * 60 * 1000,
  blockedHitLimit: 40,
  autoBlacklist: true,
  autoBlacklistStrikes: 6,
  noticeGuildMs: 30000,
  noticeDeleteMs: 8000,
  reportCooldownMs: 60000,
  cleanupInterval: 60000
};

const state = {
  users: new Map(),
  userWindows: new Map(),
  guildWindows: new Map(),
  autocompleteWindows: new Map(),
  globalWindow: [],
  notices: new Map(),
  lockdownUntil: 0,
  installed: false,
  stats: { blocked: 0, violations: 0, autoBlacklisted: 0, restLimited: 0, lockdowns: 0 }
};

function prune(list, now) {
  while (list.length && now - list[0][0] >= CONFIG.window) list.shift();
}

function total(list) {
  let sum = 0;
  for (const entry of list) sum += entry[1];
  return sum;
}

function windowFor(map, key) {
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }
  return list;
}

function isOwner(client, userId) {
  const owners = [].concat(client.config?.ownerID || [], client.owners || []).map(String);
  return owners.includes(String(userId));
}

function canNotify(key, ms) {
  const now = Date.now();
  const until = state.notices.get(key) || 0;
  if (until > now) return false;
  state.notices.set(key, now + ms);
  return true;
}

function formatDuration(ms) {
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  return `${hours}h`;
}

function notice(title, body) {
  return new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(body));
}

function blockNotice(decision) {
  const stage = CONFIG.autoBlacklist
    ? `\n> **Warning level:** \`${decision.strikes} of ${CONFIG.autoBlacklistStrikes}\``
    : "";
  const warning = CONFIG.autoBlacklist
    ? "Keep it up and the pause gets longer. Repeated spam leads to an automatic blacklist."
    : "Keep it up and the pause gets longer.";

  return notice(
    "Slow Down",
    `You are sending requests too quickly, so your commands are paused for a moment.\n\n` +
    `> **Pause:** \`${formatDuration(decision.duration)}\`\n` +
    `> **Resumes:** <t:${Math.ceil(decision.retryAt / 1000)}:R>${stage}\n\n` +
    warning
  );
}

function shortBlockNotice(decision) {
  return notice(
    "Rate Limited",
    `Your commands are paused because of too many requests.\n\n` +
    `> **Resumes:** <t:${Math.ceil(decision.retryAt / 1000)}:R>`
  );
}

function guildNotice() {
  return notice(
    "Server Busy",
    `This server is sending too many requests at once.\n\n` +
    `> Please wait a few seconds and try again.`
  );
}

function blacklistNotice() {
  return notice(
    "Access Restricted",
    `You are blacklisted from using this bot, so your commands will not be processed.\n\n` +
    `> If you believe this is a mistake, you can appeal in the support server.`
  );
}

function containerFor(decision) {
  if (decision.reason === "guild") return guildNotice();
  if (decision.reason === "blacklisted") return blacklistNotice();
  if (decision.reason === "blocked") return shortBlockNotice(decision);
  return blockNotice(decision);
}

function startLockdown(client, cause) {
  const now = Date.now();
  if (state.lockdownUntil > now) return;

  state.lockdownUntil = now + CONFIG.lockdownMs;
  state.stats.lockdowns++;
  client.logger.log(`Rate Limit | High traffic mode on for ${formatDuration(CONFIG.lockdownMs)} | ${cause}`, "warn");
  report(client, "High Traffic Mode", [
    `**Cause:** ${cause}`,
    `**Duration:** \`${formatDuration(CONFIG.lockdownMs)}\``,
    `**User limit:** \`${Math.max(2, Math.floor(CONFIG.userLimit * CONFIG.lockdownFactor))}\` per \`${CONFIG.window / 1000}s\``
  ], "lockdown");
}

function report(client, title, lines, key) {
  const url = client.config?.Webhooks?.ratelimit;
  if (!url || !canNotify(`report:${key}`, CONFIG.reportCooldownMs)) return;

  try {
    const embed = new EmbedBuilder()
      .setColor(PINK)
      .setDescription(`### ${title}\n\n${lines.join("\n")}`)
      .setTimestamp();

    new WebhookClient({ url })
      .send({ embeds: [embed], allowedMentions: { parse: [] } })
      .catch((error) => client.logger.log(`Rate Limit | Report failed | ${error.message}`, "error"));
  } catch (error) {
    client.logger.log(`Rate Limit | Report failed | ${error.message}`, "error");
  }
}

function applyAutoBlacklist(client, ctx, strikes) {
  state.stats.autoBlacklisted++;
  const reason = "Automatic: repeated command spam";

  try {
    client.db.blacklist.set(ctx.userId, { developer: client.user.id, reason });
  } catch (error) {
    client.logger.log(`Rate Limit | Auto blacklist failed | User: ${ctx.userId} | ${error.message}`, "error");
    return;
  }

  client.logger.log(`Rate Limit | Auto blacklisted | User: ${ctx.userId} | Strikes: ${strikes}`, "warn");

  try {
    require("./accessNotifier").notifyBlacklisted(client, ctx.userId, { moderator: client.user, reason });
  } catch (error) {
    client.logger.log(`Rate Limit | Blacklist notice failed | ${error.message}`, "error");
  }

  report(client, "Auto Blacklist", [
    `**User:** \`${ctx.userId}\``,
    `**Server:** \`${ctx.guildId || "Direct message"}\``,
    `**Strikes:** \`${strikes}\``,
    `**Reason:** ${reason}`
  ], `blacklist:${ctx.userId}`);
}

function penalize(client, ctx, user, now) {
  if (now - user.lastViolation > CONFIG.strikeDecay) user.strikes = 0;

  user.strikes++;
  user.lastViolation = now;
  user.hits = 0;

  const ladder = CONFIG.penaltyLadder;
  const duration = ladder[Math.min(user.strikes - 1, ladder.length - 1)];
  user.blockedUntil = now + duration;

  state.userWindows.delete(ctx.userId);
  state.stats.violations++;

  client.logger.log(
    `Rate Limit | User paused | User: ${ctx.userId} | Strike: ${user.strikes} | Pause: ${formatDuration(duration)}`,
    "warn"
  );

  if (user.strikes >= 2) {
    report(client, "Repeat Offender", [
      `**User:** \`${ctx.userId}\``,
      `**Server:** \`${ctx.guildId || "Direct message"}\``,
      `**Strike:** \`${user.strikes}\``,
      `**Pause:** \`${formatDuration(duration)}\``
    ], `offender:${ctx.userId}`);
  }

  if (CONFIG.autoBlacklist && user.strikes >= CONFIG.autoBlacklistStrikes) {
    applyAutoBlacklist(client, ctx, user.strikes);
  }

  return { duration, strikes: user.strikes, retryAt: user.blockedUntil };
}

function getUser(userId) {
  let user = state.users.get(userId);
  if (!user) {
    user = { strikes: 0, lastViolation: 0, blockedUntil: 0, hits: 0, recent: [] };
    state.users.set(userId, user);
  }
  return user;
}

function evaluate(client, ctx) {
  if (isOwner(client, ctx.userId)) return { allowed: true };

  const now = Date.now();

  if (ctx.checkBlacklist) {
    try {
      if (client.db.blacklist.get(ctx.userId)) {
        return { allowed: false, reason: "blacklisted", first: canNotify(`blacklist:${ctx.userId}`, 30000) };
      }
    } catch (error) {
      client.logger.log(`Rate Limit | Blacklist check failed | ${error.message}`, "error");
    }
  }

  const user = getUser(ctx.userId);

  if (ctx.kind === "autocomplete") {
    const list = windowFor(state.autocompleteWindows, ctx.userId);
    prune(list, now);
    if (total(list) >= CONFIG.autocompleteLimit) {
      return { allowed: false, reason: "autocomplete", first: false };
    }
    list.push([now, 1]);
    return { allowed: true };
  }

  const globalWindow = state.globalWindow;
  prune(globalWindow, now);
  globalWindow.push([now, 1]);
  if (total(globalWindow) > CONFIG.globalLimit) startLockdown(client, "Global request spike");

  if (user.blockedUntil > now) {
    user.hits++;
    state.stats.blocked++;

    if (user.hits >= CONFIG.blockedHitLimit) {
      const info = penalize(client, ctx, user, now);
      return { allowed: false, reason: "blocked", first: false, ...info };
    }

    return { allowed: false, reason: "blocked", first: false, retryAt: user.blockedUntil, duration: user.blockedUntil - now, strikes: user.strikes };
  }

  let weight = CONFIG.weights[ctx.kind] ?? 1;

  user.recent = user.recent.filter((entry) => now - entry.t < CONFIG.duplicateWindow);
  const repeats = user.recent.filter((entry) => entry.key === ctx.key).length;
  if (repeats >= CONFIG.duplicateFree) weight += 1;
  user.recent.push({ key: ctx.key, t: now });
  if (user.recent.length > 12) user.recent.shift();

  const userList = windowFor(state.userWindows, ctx.userId);
  prune(userList, now);
  userList.push([now, weight]);

  const lockdown = state.lockdownUntil > now;
  const limit = lockdown
    ? Math.max(2, Math.floor(CONFIG.userLimit * CONFIG.lockdownFactor))
    : CONFIG.userLimit;

  if (total(userList) > limit) {
    const info = penalize(client, ctx, user, now);
    state.stats.blocked++;
    return { allowed: false, reason: "user", first: true, ...info };
  }

  if (ctx.guildId) {
    const guildList = windowFor(state.guildWindows, ctx.guildId);
    prune(guildList, now);
    guildList.push([now, weight]);

    if (total(guildList) > CONFIG.guildLimit) {
      state.stats.blocked++;
      return { allowed: false, reason: "guild", first: canNotify(`guild:${ctx.guildId}`, CONFIG.noticeGuildMs) };
    }
  }

  return { allowed: true };
}

function interactionKind(interaction) {
  if (interaction.isAutocomplete?.()) return "autocomplete";
  if (interaction.isMessageComponent?.()) return "component";
  if (interaction.isModalSubmit?.()) return "modal";
  return "command";
}

function interactionKey(interaction) {
  return String(interaction.commandName || interaction.customId || "interaction").slice(0, 100);
}

function denyInteraction(interaction, decision) {
  if (decision.reason === "autocomplete") {
    return interaction.respond([]).catch(() => null);
  }

  if (interaction.isMessageComponent?.() && (decision.reason === "blocked" || !decision.first)) {
    return interaction.deferUpdate().catch(() => null);
  }

  const options = {
    components: [containerFor(decision)],
    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] }
  };

  if (interaction.replied || interaction.deferred) {
    return interaction.followUp(options).catch(() => null);
  }

  return interaction.reply(options).catch(() => null);
}

function admitInteraction(client, interaction) {
  const userId = interaction.user?.id;
  if (!userId) return true;

  const decision = evaluate(client, {
    userId,
    guildId: interaction.guildId,
    kind: interactionKind(interaction),
    key: interactionKey(interaction),
    checkBlacklist: true
  });

  if (decision.allowed) return true;

  denyInteraction(interaction, decision);
  return false;
}

function denyMessage(client, message, decision) {
  if (decision.reason === "blocked" || !decision.first) return;

  const perms = message.channel.permissionsFor?.(client.user);
  if (perms && !perms.has("SendMessages")) return;

  const remaining = decision.retryAt ? decision.retryAt - Date.now() : CONFIG.noticeDeleteMs;

  message.channel
    .send({
      components: [containerFor(decision)],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { parse: [] }
    })
    .then((sent) => {
      setTimeout(() => sent.delete().catch(() => null), Math.max(2000, Math.min(CONFIG.noticeDeleteMs, remaining)));
    })
    .catch(() => null);
}

function guardMessage(client, message, command) {
  const decision = evaluate(client, {
    userId: message.author.id,
    guildId: message.guild?.id,
    kind: "command",
    key: String(message.content || "").toLowerCase().slice(0, 100)
  });

  if (decision.allowed) return true;

  denyMessage(client, message, decision);
  return false;
}

function attachRestMonitor(client) {
  if (!client.rest || typeof client.rest.on !== "function") return;

  client.rest.on("rateLimited", (info) => {
    state.stats.restLimited++;

    if (info.global) startLockdown(client, "Discord global rate limit");

    if (!canNotify(`rest:${info.method}:${info.route}`, 10000)) return;
    client.logger.log(
      `Rate Limit | Discord API limited | ${info.method} ${info.route} | Retry in ${Math.ceil(info.timeToReset)}ms | Global: ${Boolean(info.global)}`,
      "warn"
    );
  });

  client.rest.on("invalidRequestWarning", (info) => {
    if (!canNotify("rest:invalid", 30000)) return;
    client.logger.log(
      `Rate Limit | Invalid request warning | Count: ${info.count} | Resets in ${Math.ceil(info.remainingTime)}ms`,
      "warn"
    );
  });
}

function cleanup() {
  const now = Date.now();

  for (const map of [state.userWindows, state.guildWindows, state.autocompleteWindows]) {
    for (const [key, list] of map) {
      prune(list, now);
      if (!list.length) map.delete(key);
    }
  }

  prune(state.globalWindow, now);

  for (const [userId, user] of state.users) {
    const idle = user.blockedUntil <= now && now - user.lastViolation > CONFIG.strikeDecay;
    if (idle && !state.userWindows.has(userId)) state.users.delete(userId);
  }

  for (const [key, until] of state.notices) {
    if (until <= now) state.notices.delete(key);
  }
}

function install(client) {
  if (state.installed) return;
  state.installed = true;

  const originalEmit = client.emit.bind(client);

  client.emit = function (event, ...args) {
    if (event === "interactionCreate" && args[0] && !admitInteraction(client, args[0])) {
      return false;
    }
    return originalEmit(event, ...args);
  };

  attachRestMonitor(client);

  const timer = setInterval(cleanup, CONFIG.cleanupInterval);
  if (typeof timer.unref === "function") timer.unref();

  client.logger.log(
    `Rate Limit | Protection active | ${CONFIG.userLimit} actions per ${CONFIG.window / 1000}s per user`,
    "ready"
  );
}

function getStats() {
  return {
    ...state.stats,
    trackedUsers: state.users.size,
    pausedUsers: [...state.users.values()].filter((user) => user.blockedUntil > Date.now()).length,
    highTraffic: state.lockdownUntil > Date.now()
  };
}

module.exports = { install, guardMessage, canNotify, getStats, CONFIG };
