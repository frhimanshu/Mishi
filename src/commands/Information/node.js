const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;

const NODE_STATE_LABEL = {
    0: "Connecting",
    1: "Connected",
    2: "Disconnecting",
    3: "Disconnected"
};

function formatUptime(ms) {
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const parts = [];
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    if (m > 0) parts.push(`${m}m`);
    parts.push(`${sec}s`);
    return parts.join(" ");
}

function formatDuration(ms) {
    if (!ms || ms <= 0) return "0:00";
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
    return `${m}:${String(sec).padStart(2, "0")}`;
}

function memBar(used, total, len = 12) {
    if (!total || total === 0) return "░".repeat(len);
    const filled = Math.min(Math.round((used / total) * len), len);
    return "█".repeat(filled) + "░".repeat(len - filled);
}

function mb(bytes) {
    return `${Math.round(bytes / 1024 / 1024)} MB`;
}

function pct(val) {
    return `${(val * 100).toFixed(2)}%`;
}

function buildNodeBlock(node, guildNodeName) {
    const state = NODE_STATE_LABEL[node.state] ?? "Unknown";
    const connected = node.state === 1;
    const isGuildNode = guildNodeName && node.name === guildNodeName;
    const indicator = connected ? "🟢" : "🔴";
    const tag = isGuildNode ? ` ← this guild` : "";

    if (!connected || !node.stats) {
        return `**${indicator} \`${node.name}\`${tag}** — ${state}\n> No stats available.`;
    }

    const { stats } = node;
    const usedMem = stats.memory.used;
    const totalMem = stats.memory.reservable;
    const memPct = totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0;

    return (
        `**${indicator} \`${node.name}\`${tag}** — ${state}\n` +
        `> Players \`:\` **\`${stats.players}\`**  •  Playing \`:\` **\`${stats.playingPlayers}\`**  •  Uptime \`:\` **\`${formatUptime(stats.uptime)}\`**\n` +
        `> Memory \`:\` **\`${memBar(usedMem, totalMem)} ${memPct}%\`** (\`${mb(usedMem)} / ${mb(totalMem)}\`)\n` +
        `> CPU Cores \`:\` **\`${stats.cpu.cores}\`**  •  System \`:\` **\`${pct(stats.cpu.systemLoad)}\`**  •  Lavalink \`:\` **\`${pct(stats.cpu.lavalinkLoad)}\`**`
    );
}

function buildGuildPlayerBlock(player) {
    const nodeName = player.shoukaku?.node?.name ?? "Unknown";
    const current = player.queue?.current;
    const upcoming = player.queue?.tracks?.length ?? 0;
    const loop = player.loop ?? "none";
    const volume = player.volume ?? 80;

    let stateLabel;
    if (player.playing && !player.paused) stateLabel = "Playing";
    else if (player.paused) stateLabel = "Paused";
    else stateLabel = "Idle";

    const statusLine =
        `> Node \`:\` **\`${nodeName}\`**  •  State \`:\` **\`${stateLabel}\`**  •  Volume \`:\` **\`${volume}%\`**  •  Loop \`:\` **\`${loop}\`**`;

    if (!current) {
        return `**🎵 This Guild's Player**\n${statusLine}\n> Track \`:\` **\`Nothing playing\`**`;
    }

    const pos = formatDuration(player.position ?? 0);
    const dur = formatDuration(current.length ?? 0);
    const requester = current.requester?.globalName ?? current.requester?.username ?? "Unknown";

    return (
        `**🎵 This Guild's Player**\n` +
        `${statusLine}\n` +
        `> Track \`:\` **\`${current.title}\`** by \`${current.author}\`\n` +
        `> Position \`:\` **\`${pos} / ${dur}\`**  •  Queue \`:\` **\`${upcoming} track${upcoming !== 1 ? "s" : ""}\`**  •  Requested by \`${requester}\``
    );
}

async function handle(source, client, isInteraction) {
    const guildId = isInteraction ? source.guildId : source.guild?.id;
    const player = guildId ? client.manager.players?.get(guildId) : null;
    const guildNodeName = player?.shoukaku?.node?.name ?? null;

    const allNodes = [...client.manager.shoukaku.nodes.values()];

    if (!allNodes.length) {
        const container = new ContainerBuilder()
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(`# Node Dashboard`))
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(`**No Lavalink nodes configured.**`))
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));

        const opts = { components: [container], flags: MessageFlags.IsComponentsV2 };
        return isInteraction ? source.reply(opts) : source.reply(opts);
    }

    const container = new ContainerBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`# Node Dashboard`))
        .addSeparatorComponents(new SeparatorBuilder());

    if (player) {
        container
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(buildGuildPlayerBlock(player)))
            .addSeparatorComponents(new SeparatorBuilder());
    } else if (guildId) {
        container
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(`**🎵 This Guild's Player**\n> No active player in this guild.`))
            .addSeparatorComponents(new SeparatorBuilder());
    }

    const connected = allNodes.filter(n => n.state === 1);
    const rest = allNodes.filter(n => n.state !== 1);
    const sorted = [...connected, ...rest];

    sorted.forEach((node, i) => {
        container.addTextDisplayComponents(
            new TextDisplayBuilder().setContent(buildNodeBlock(node, guildNodeName))
        );
        if (i < sorted.length - 1) {
            container.addSeparatorComponents(new SeparatorBuilder());
        }
    });

    const totalPlayers = client.manager.players.size;

    container
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `-# ${connected.length}/${allNodes.length} nodes online  •  Total active players: \`${totalPlayers}\``
        ))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
container.setAccentColor(0xFCE0E5);
    const opts = { components: [container], flags: MessageFlags.IsComponentsV2 };
    return isInteraction ? source.reply(opts) : source.reply(opts);
}

module.exports = {
    name: "node",
    aliases: ["nodes"],
    category: "Information",
    description: "Shows all Lavalink node stats and this guild's active player info",
    args: false,
    usage: "",
    owner: true,
    cooldown: 3,
    slashOptions: [],

    async slashExecute(interaction, client) {
        if (!client.owners.includes(interaction.user.id)) return;
        await handle(interaction, client, true);
    },

    async execute(message, args, client) {
        if (!client.owners.includes(message.author.id)) return;
        await handle(message, client, false);
    }
};
