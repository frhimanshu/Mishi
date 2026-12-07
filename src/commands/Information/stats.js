const fs = require("fs");
const path = require("path");
const os = require("os");
const moment = require("moment");
require("moment-duration-format");

const {
  ContainerBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const TEAM_OWNER = { id: "1014833598303576115", name: "**Himanshu**" };
const TEAM_MEMBERS = [
  { id: "1336664274969296977", name: "**const**" },
  { id: "1554460930883068014", name: "**Karan**" },
  { id: "1379844667792949421", name: "𝑹𝒆𝑿𝒙" },
];

function accentColor(value) {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const raw = value.trim();
    if (/^0x[0-9a-fA-F]+$/.test(raw)) return parseInt(raw, 16);
    const hex = raw.replace(/^#/, "");
    if (/^[0-9a-fA-F]{6}$/.test(hex)) return parseInt(hex, 16);
  }
  return null;
}

function resolveStateEnum() {
  const modules = [];

  try {
    const kazagumoPath = require.resolve("kazagumo");
    const shoukakuPath = require.resolve("shoukaku", { paths: [path.dirname(kazagumoPath)] });
    modules.push(require(shoukakuPath));
  } catch (_) {}

  try {
    modules.push(require("shoukaku"));
  } catch (_) {}

  for (const mod of modules) {
    const state = mod && (mod.State || (mod.Constants && mod.Constants.State));
    if (state && typeof state.CONNECTED === "number") return state.CONNECTED;
  }

  return 2;
}

const CONNECTED_STATE = resolveStateEnum();

function nodeConnected(node) {
  if (!node) return false;
  if (node.ws && typeof node.ws.readyState === "number" && node.ws.readyState === 1) return true;
  return node.state === CONNECTED_STATE;
}

function bar(percent, length = 10) {
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  const filled = Math.round((p / 100) * length);
  return "\u2588".repeat(filled) + "\u2591".repeat(length - filled);
}

function safeRead(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  const gb = value / 1024 / 1024 / 1024;
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function cleanCpuModel(model) {
  return String(model || "Unknown")
    .replace(/\((R|TM)\)/gi, "")
    .replace(/\s+CPU\s*@.*$/i, "")
    .replace(/\s+@\s*[\d.]+\s*GHz/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cpuSpeedGhz(osSpeed) {
  let mhz = Number(osSpeed) || 0;
  if (!mhz) {
    const info = safeRead("/proc/cpuinfo");
    const match = info && info.match(/^cpu MHz\s*:\s*([\d.]+)/m);
    if (match) mhz = Number(match[1]);
  }
  return mhz > 0 ? `${(mhz / 1000).toFixed(2)} GHz` : null;
}

function readMemInfo() {
  const raw = safeRead("/proc/meminfo");
  const info = {};

  if (raw) {
    for (const line of raw.split("\n")) {
      const match = line.match(/^(\w+):\s+(\d+)\s*kB/);
      if (match) info[match[1]] = Number(match[2]) * 1024;
    }
  }

  const total = info.MemTotal || os.totalmem();
  let available;

  if (info.MemAvailable !== undefined) {
    available = info.MemAvailable;
  } else if (info.MemFree !== undefined) {
    available = info.MemFree + (info.Buffers || 0) + (info.Cached || 0);
  } else {
    available = os.freemem();
  }

  return { total, used: Math.max(total - available, 0) };
}

function readCgroupMemory() {
  const v2 = safeRead("/sys/fs/cgroup/memory.max");

  if (v2 !== null) {
    const limit = Number(v2.trim());
    return { limit: Number.isFinite(limit) && limit > 0 ? limit : null };
  }

  const v1 = safeRead("/sys/fs/cgroup/memory/memory.limit_in_bytes");

  if (v1 !== null) {
    const limit = Number(v1.trim());
    return { limit: Number.isFinite(limit) && limit > 0 && limit < 1e15 ? limit : null };
  }

  return null;
}

function readDisk() {
  try {
    const stats = fs.statfsSync("/");
    const total = stats.blocks * stats.bsize;
    const free = stats.bavail * stats.bsize;
    return total > 0 ? { total, used: total - free } : null;
  } catch {
    return null;
  }
}

function readOsName() {
  const raw = safeRead("/etc/os-release");
  const match = raw && raw.match(/^PRETTY_NAME="?([^"\n]+)"?/m);
  return match ? match[1] : os.type();
}

function cpuTimes() {
  let idle = 0;
  let total = 0;

  for (const cpu of os.cpus()) {
    for (const value of Object.values(cpu.times)) total += value;
    idle += cpu.times.idle;
  }

  return { idle, total };
}

async function sampleCpu(cores, duration = 500) {
  const before = cpuTimes();
  const processStart = process.cpuUsage();
  const timeStart = process.hrtime.bigint();

  await new Promise((resolve) => setTimeout(resolve, duration));

  const after = cpuTimes();
  const processDelta = process.cpuUsage(processStart);
  const elapsedMicro = Number(process.hrtime.bigint() - timeStart) / 1000;

  const totalDelta = after.total - before.total;
  const idleDelta = after.idle - before.idle;

  const system = totalDelta > 0 ? ((totalDelta - idleDelta) / totalDelta) * 100 : 0;
  const bot = elapsedMicro > 0
    ? ((processDelta.user + processDelta.system) / (elapsedMicro * Math.max(cores, 1))) * 100
    : 0;

  const clamp = (value) => Math.max(0, Math.min(100, value));

  return { system: clamp(system), bot: clamp(bot) };
}

function ownerIds(client) {
  const values = [client.config?.ownerID, client.config?.owners, client.owners];
  return values
    .flatMap((value) => (Array.isArray(value) ? value : value ? [value] : []))
    .map(String);
}

module.exports = {
  name: "stats",
  category: "Information",
  description: "Show bot statistics",
  args: false,
  usage: "",
  aliases: ["statistics", "botinfo", "bi"],
  userPerms: [],
  owner: false,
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
          await interaction.editReply(options);
          return interaction.fetchReply();
        }

        if (interaction.replied) {
          return interaction.followUp(options);
        }

        await interaction.reply(options);
        return interaction.fetchReply();
      },
    };

    const args = [];

    if (interaction.options) {
      for (const option of interaction.options.data) {
        if (option.value !== undefined) {
          args.push(option.value.toString());
        }
      }
    }

    return this.execute(
      interactionWrapper,
      args,
      client,
      client.prefix
    );
  },

  async execute(message, args, client, prefix) {
    const botName = client.user?.username || "Discord Bot";
    const requestedBy = message.author?.username || "Unknown";

    const guildCount = client.guilds.cache.size;
    const userCount = client.users.cache.size;
    const shardId = (message.guild?.shardId || 0) + 1;
    const totalShards = client.shard?.count || 1;
    const ping = client.ws.ping;

    const players = client.manager
      ? Array.from(client.manager.players.values())
      : [];

    const totalPlayers = players.length;
    const playingPlayers = players.filter((player) => player.playing).length;
    const idlePlayers = totalPlayers - playingPlayers;

    const nodes = client.manager?.shoukaku?.nodes
      ? Array.from(client.manager.shoukaku.nodes.values())
      : [];

    const connectedNodes = nodes.filter(nodeConnected).length;

    const uptime = moment
      .duration(process.uptime() * 1000)
      .format("DD[d] HH[h] mm[m] ss[s]");

    const djsVersion = require("discord.js").version;

    const prefixCommands = client.commands?.size ?? 0;
    const slashCommands = client.slashCommands?.size ?? 0;

    const numb = (number) =>
      client.numb ? client.numb(number) : number.toLocaleString();

    const header = new TextDisplayBuilder()
      .setContent(`### ${botName}'s Statistics\n-# Requested by **${requestedBy}**`);

    const getButtons = (active, disabled = false) => {
      const button = (id, label) =>
        new ButtonBuilder()
          .setCustomId(id)
          .setLabel(label)
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(disabled || active === id);

      return new ActionRowBuilder().addComponents(
        button("stats_overview", "Overview"),
        button("stats_bot", "Bot"),
        button("stats_system", "System"),
        button("stats_music", "Music"),
        button("stats_team", "Team")
      );
    };

    const start = () =>
      new ContainerBuilder()
        .addTextDisplayComponents(header)
        .addSeparatorComponents(new SeparatorBuilder());

    const finish = (container, active, disabled = false) => {
      container
        .addSeparatorComponents(new SeparatorBuilder())
        .addActionRowComponents(getButtons(active, disabled))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

      const accent = accentColor(client?.config?.color);
      if (accent !== null) container.setAccentColor(accent);

      return container;
    };

    const buildOverview = () => {
      const container = start();
      const body = new TextDisplayBuilder().setContent(
        `**Overview**\n` +
        `> **Guilds:** ${numb(guildCount)}\n` +
        `> **Users:** ${numb(userCount)}\n` +
        `> **Ping:** ${ping}ms\n` +
        `> **Uptime:** ${uptime}\n` +
        `> **Players:** ${totalPlayers} \u2014 ${playingPlayers} playing\n` +
        `> **Nodes:** ${connectedNodes}/${nodes.length} online`
      );

      const avatar = client.user?.displayAvatarURL?.({ extension: "png", size: 256 });

      if (avatar) {
        container.addSectionComponents(
          new SectionBuilder()
            .addTextDisplayComponents(body)
            .setThumbnailAccessory(new ThumbnailBuilder().setURL(avatar))
        );
      } else {
        container.addTextDisplayComponents(body);
      }

      return finish(container, "stats_overview");
    };

    const buildBot = () => {
      const container = start();
      const owner = ownerIds(client)[0];

      container.addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `**Bot**\n` +
          `> **Guilds:** ${numb(guildCount)}\n` +
          `> **Cached Users:** ${numb(userCount)}\n` +
          `> **Shard:** ${shardId}/${totalShards}\n` +
          `> **Gateway Ping:** ${ping}ms\n` +
          `> **Commands:** ${numb(prefixCommands)} prefix \u2022 ${numb(slashCommands)} slash\n` +
          `> **Created:** <t:${Math.floor((client.user?.createdTimestamp || Date.now()) / 1000)}:R>\n` +
          `> **Owner:** ${owner ? `<@${owner}>` : "Unknown"}\n` +
          `> **Players:** ${totalPlayers} \u2014 ${playingPlayers} playing, ${idlePlayers} idle\n` +
          `> **Uptime:** ${uptime}`
        )
      );

      return finish(container, "stats_bot");
    };

    const buildSystem = async () => {
      const container = start();

      const cpus = os.cpus();
      const cores = cpus.length;
      const model = cleanCpuModel(cpus[0]?.model);
      const speed = cpuSpeedGhz(cpus[0]?.speed);
      const usage = await sampleCpu(cores);

      const vps = readMemInfo();
      const vpsPercent = vps.total > 0 ? (vps.used / vps.total) * 100 : 0;

      const memory = process.memoryUsage();
      const cgroup = readCgroupMemory();
      const botLimit = cgroup?.limit && cgroup.limit < vps.total ? cgroup.limit : null;
      const botBase = botLimit || vps.total;
      const botPercent = botBase > 0 ? (memory.rss / botBase) * 100 : 0;

      const disk = readDisk();
      const diskPercent = disk ? (disk.used / disk.total) * 100 : 0;

      const vpsUptime = moment
        .duration(os.uptime() * 1000)
        .format("D[d] H[h] m[m]");

      const lines = [
        `**System**`,
        `> **CPU:** ${model}`,
        `> **Cores:** ${cores} vCPU${speed ? ` @ ${speed}` : ""}`,
        `> **CPU Usage:** VPS ${usage.system.toFixed(1)}% \u2022 Bot ${usage.bot.toFixed(1)}%`,
        `> **VPS RAM:** ${bar(vpsPercent)} ${Math.round(vpsPercent)}% \u2014 ${formatBytes(vps.used)} / ${formatBytes(vps.total)}`,
        `> **Bot RAM:** ${formatBytes(memory.rss)} / ${formatBytes(botBase)} ${botLimit ? "limit" : "of VPS"} (${botPercent.toFixed(1)}%)`,
        `> **Heap:** ${(memory.heapUsed / 1024 / 1024).toFixed(1)} / ${(memory.heapTotal / 1024 / 1024).toFixed(1)} MB`,
      ];

      if (disk) {
        lines.push(`> **Disk:** ${bar(diskPercent)} ${Math.round(diskPercent)}% \u2014 ${formatBytes(disk.used)} / ${formatBytes(disk.total)}`);
      }

      lines.push(
        `> **OS:** ${readOsName()} \u2022 ${os.platform()} ${os.arch()}`,
        `> **Kernel:** ${os.release()}`,
        `> **VPS Uptime:** ${vpsUptime}`,
        `> **Node:** ${process.version} \u2022 **discord.js:** v${djsVersion}`,
        `> **PID:** ${process.pid}`
      );

      container.addTextDisplayComponents(
        new TextDisplayBuilder().setContent(lines.join("\n"))
      );

      return finish(container, "stats_system");
    };

    const buildMusic = () => {
      const container = start();

      const lines = [
        `**Music**`,
        `> **Nodes:** ${connectedNodes}/${nodes.length} online`,
        `> **Players:** ${totalPlayers}`,
        `> **Playing:** ${playingPlayers}`,
        `> **Idle:** ${idlePlayers}`,
      ];

      if (nodes.length) {
        lines.push(`> **Node List:**`);
        for (const node of nodes.slice(0, 10)) {
          lines.push(`> \u2022 \`${node.name}\` \u2014 ${nodeConnected(node) ? "Connected" : "Disconnected"}`);
        }
      }

      container.addTextDisplayComponents(
        new TextDisplayBuilder().setContent(lines.join("\n"))
      );

      return finish(container, "stats_music");
    };

    const buildTeam = () => {
      const container = start();
      const link = (member) => `> [${member.name}](https://discord.com/users/${member.id})`;
      const total = TEAM_MEMBERS.length + 1;

      const lines = [
        `**Team** \u2014 ${total} members`,
        `**Developer**`,
        link(TEAM_OWNER),
        `**Owners**`,
        ...TEAM_MEMBERS.map(link),
      ];

      container.addTextDisplayComponents(
        new TextDisplayBuilder().setContent(lines.join("\n"))
      );

      return finish(container, "stats_team");
    };

    const builders = {
      stats_overview: buildOverview,
      stats_bot: buildBot,
      stats_system: buildSystem,
      stats_music: buildMusic,
      stats_team: buildTeam,
    };

    let page = "stats_overview";

    const reply = await message
      .reply({
        components: [buildOverview()],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { repliedUser: false, parse: [] },
      })
      .catch(() => null);

    if (!reply || typeof reply.createMessageComponentCollector !== "function") return;

    const collector = reply.createMessageComponentCollector({ time: 300000 });

    collector.on("collect", async (interaction) => {
      if (interaction.user.id !== message.author.id) {
        return interaction
          .reply({
            content: "This dashboard belongs to the command user.",
            ephemeral: true,
          })
          .catch(() => {});
      }

      if (!builders[interaction.customId]) return;
      page = interaction.customId;

      let container;
      try {
        container = await builders[page]();
      } catch (_) {
        container = buildOverview();
      }

      await interaction
        .update({
          components: [container],
          flags: MessageFlags.IsComponentsV2,
          allowedMentions: { parse: [] },
        })
        .catch(() => {});
    });

    collector.on("end", async () => {
      const expired = finish(
        new ContainerBuilder()
          .addTextDisplayComponents(header)
          .addSeparatorComponents(new SeparatorBuilder())
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent("**This dashboard has expired.**")
          ),
        page,
        true
      );

      await reply
        .edit({
          components: [expired],
          flags: MessageFlags.IsComponentsV2,
        })
        .catch(() => {});
    });
  },
};
