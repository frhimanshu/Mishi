const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require("discord.js");

const PINK = 0xfce0e5;
const SEND_GAP_MS = 600;

let chain = Promise.resolve();

function enqueue(task) {
  const run = chain.then(task, task);
  const gap = () => new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS));
  chain = run.then(gap, gap);
  return run;
}

function unix(date) {
  return Math.floor(new Date(date).getTime() / 1000);
}

function formatDuration(ms) {
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  const parts = [];
  if (days) parts.push(`${days} day${days === 1 ? "" : "s"}`);
  if (hours) parts.push(`${hours} hour${hours === 1 ? "" : "s"}`);
  if (minutes) parts.push(`${minutes} minute${minutes === 1 ? "" : "s"}`);

  return parts.slice(0, 2).join(" ");
}

function moderatorLine(moderator) {
  if (!moderator) return "System";
  return `${moderator.username || "Unknown"} (\`${moderator.id}\`)`;
}

function cleanReason(reason) {
  return String(reason || "No reason provided").replace(/\s+/g, " ").trim().slice(0, 300);
}

function buildCard(client, title, description, details, note) {
  const container = new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder())
    .addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(description))
        .setThumbnailAccessory(
          new ThumbnailBuilder().setURL(client.user.displayAvatarURL({ extension: "png", size: 256 }))
        )
    )
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(details.map((line) => `> ${line}`).join("\n")))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(note));

  const support = client.config?.links?.support;
  if (support) {
    container
      .addSeparatorComponents(new SeparatorBuilder())
      .addActionRowComponents(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setLabel("Support Server").setStyle(ButtonStyle.Link).setURL(support)
        )
      );
  }

  return container;
}

function deliver(client, target, container, label) {
  return enqueue(async () => {
    const targetId = typeof target === "string" ? target : target?.id;

    try {
      const user = typeof target === "string" ? await client.users.fetch(target) : target;

      await user.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
      });

      client.logger.log(`Access Notice | ${label} sent | User: ${targetId}`, "log");
      return true;
    } catch (error) {
      client.logger.log(`Access Notice | ${label} failed | User: ${targetId} | ${error.message}`, "warn");
      return false;
    }
  });
}

function expiryDetails(expiresAt) {
  if (!expiresAt) {
    return ["**Duration:** Permanent", "**Expires:** Never"];
  }

  const expiry = new Date(expiresAt);
  const remaining = expiry.getTime() - Date.now();

  return [
    `**Duration:** ${formatDuration(remaining)}`,
    `**Expires:** <t:${unix(expiry)}:F> (<t:${unix(expiry)}:R>)`
  ];
}

function notifyBlacklisted(client, target, { moderator, reason } = {}) {
  const container = buildCard(
    client,
    "You Have Been Blacklisted",
    `You have been **blacklisted** from using **${client.user.username}**. Your commands will no longer be processed.`,
    [
      `**Reason:** ${cleanReason(reason)}`,
      `**Moderator:** ${moderatorLine(moderator)}`,
      `**Date:** <t:${unix(Date.now())}:F>`
    ],
    "If you believe this was a mistake, you can appeal in the support server and our team will review your case."
  );

  return deliver(client, target, container, "Blacklist notice");
}

function notifyUnblacklisted(client, target, { moderator } = {}) {
  const container = buildCard(
    client,
    "Blacklist Removed",
    `Good news, your blacklist on **${client.user.username}** has been lifted. You can use the bot again.`,
    [
      `**Moderator:** ${moderatorLine(moderator)}`,
      `**Date:** <t:${unix(Date.now())}:F>`
    ],
    "Please follow the rules to avoid being restricted again. If you need help, join the support server."
  );

  return deliver(client, target, container, "Blacklist removal notice");
}

function notifyNoPrefixGranted(client, target, { moderator, expiresAt } = {}) {
  const container = buildCard(
    client,
    "No-Prefix Access Granted",
    `You have been given **Global No-Prefix** access on **${client.user.username}**. You can now run commands without typing a prefix.`,
    [
      `**Granted By:** ${moderatorLine(moderator)}`,
      ...expiryDetails(expiresAt),
      `**Started:** <t:${unix(Date.now())}:F>`
    ],
    expiresAt
      ? "Your access is removed automatically when it expires, and you will get a message when that happens."
      : "This access is permanent and stays active until a moderator removes it."
  );

  return deliver(client, target, container, "No-prefix grant notice");
}

function notifyNoPrefixUpdated(client, target, { moderator, expiresAt } = {}) {
  const container = buildCard(
    client,
    "No-Prefix Access Updated",
    `Your **Global No-Prefix** access on **${client.user.username}** has been updated.`,
    [
      `**Updated By:** ${moderatorLine(moderator)}`,
      ...expiryDetails(expiresAt),
      `**Updated On:** <t:${unix(Date.now())}:F>`
    ],
    expiresAt
      ? "Your access is removed automatically when it expires, and you will get a message when that happens."
      : "This access is permanent and stays active until a moderator removes it."
  );

  return deliver(client, target, container, "No-prefix update notice");
}

function notifyNoPrefixRemoved(client, target, { moderator } = {}) {
  const container = buildCard(
    client,
    "No-Prefix Access Removed",
    `Your **Global No-Prefix** access on **${client.user.username}** has been removed. You need to use the server prefix to run commands again.`,
    [
      `**Removed By:** ${moderatorLine(moderator)}`,
      `**Date:** <t:${unix(Date.now())}:F>`
    ],
    "If you think this was a mistake, reach out in the support server."
  );

  return deliver(client, target, container, "No-prefix removal notice");
}

function notifyNoPrefixExpired(client, target, { expiredAt } = {}) {
  const container = buildCard(
    client,
    "No-Prefix Access Expired",
    `Your **Global No-Prefix** access on **${client.user.username}** has expired. You need to use the server prefix to run commands again.`,
    [
      `**Expired On:** <t:${unix(expiredAt || Date.now())}:F>`,
      `**Removed By:** Automatic expiry`
    ],
    "Want to keep the access? Ask in the support server and our team can renew it for you."
  );

  return deliver(client, target, container, "No-prefix expiry notice");
}

module.exports = {
  notifyBlacklisted,
  notifyUnblacklisted,
  notifyNoPrefixGranted,
  notifyNoPrefixUpdated,
  notifyNoPrefixRemoved,
  notifyNoPrefixExpired
};
