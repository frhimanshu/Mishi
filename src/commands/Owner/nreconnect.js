const path = require("path");

const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    MessageFlags
} = require("discord.js");

const FOOTER = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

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
        if (state && typeof state.CONNECTED === "number") {
            return {
                CONNECTED: state.CONNECTED,
                DISCONNECTED: typeof state.DISCONNECTED === "number"
                    ? state.DISCONNECTED
                    : (state.CONNECTED === 1 ? 3 : 5)
            };
        }
    }

    return { CONNECTED: 2, DISCONNECTED: 5 };
}

const STATE = resolveStateEnum();

function stateLabel(value) {
    const labels = STATE.CONNECTED === 1
        ? { 0: "Connecting", 1: "Connected", 2: "Disconnecting", 3: "Disconnected" }
        : { 0: "Connecting", 1: "Nearly Ready", 2: "Connected", 3: "Reconnecting", 4: "Disconnecting", 5: "Disconnected" };

    return labels[value] ?? "Unknown";
}

function isNodeConnected(node) {
    if (!node) return false;

    if (node.ws && typeof node.ws.readyState === "number" && node.ws.readyState === 1) return true;

    return node.state === STATE.CONNECTED;
}

function buildContainer(body, rows = []) {
    const container = new ContainerBuilder()
        .setAccentColor(PINK)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`# Reconnect Node`))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder());

    for (const row of rows) container.addActionRowComponents(row);

    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
    return container;
}

function replyOpts(body, rows = []) {
    return {
        components: [buildContainer(body, rows)],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
    };
}

function cleanMsg(err) {
    let msg = err && err.message ? err.message : String(err ?? "Unknown error");
    msg = msg.replace(/`/g, "'").replace(/\s+/g, " ").trim();
    if (msg.length > 300) msg = `${msg.slice(0, 297)}...`;
    return msg || "Unknown error";
}

function configuredNodes(client) {
    const list = client.config && Array.isArray(client.config.nodes) ? client.config.nodes : [];
    return list.filter(n => n && n.name);
}

function liveNode(client, name) {
    return client.manager?.shoukaku?.nodes?.get(name) ?? null;
}

function getDisconnectedNodes(client) {
    const result = [];
    const seen = new Set();

    for (const cfg of configuredNodes(client)) {
        seen.add(cfg.name);
        const live = liveNode(client, cfg.name);
        if (!isNodeConnected(live)) {
            result.push({ name: cfg.name, state: live ? live.state : STATE.DISCONNECTED });
        }
    }

    const all = client.manager?.shoukaku?.nodes;
    if (all) {
        for (const [name, node] of all) {
            if (seen.has(name)) continue;
            if (!isNodeConnected(node)) result.push({ name, state: node.state });
        }
    }

    return result;
}

function buildSelectRow(nodes) {
    const select = new StringSelectMenuBuilder()
        .setCustomId("nreconnect_select")
        .setPlaceholder("Select a node to reconnect")
        .addOptions(
            nodes.slice(0, 25).map(n =>
                new StringSelectMenuOptionBuilder()
                    .setLabel(n.name)
                    .setValue(n.name)
                    .setDescription(`State: ${stateLabel(n.state)}`)
            )
        );

    return new ActionRowBuilder().addComponents(select);
}

function waitForOutcome(shoukaku, name, timeoutMs) {
    return new Promise(resolve => {
        let settled = false;

        const finish = result => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            shoukaku.off("ready", onReady);
            shoukaku.off("error", onError);
            resolve(result);
        };

        const onReady = n => {
            if (n === name) finish({ ok: true });
        };
        const onError = (n, error) => {
            if (n === name) finish({ ok: false, error });
        };

        const timer = setTimeout(() => finish({ timeout: true }), timeoutMs);

        shoukaku.on("ready", onReady);
        shoukaku.on("error", onError);
    });
}

function reAddNode(shoukaku, cfg) {
    try {
        shoukaku.removeNode(cfg.name);
    } catch (_) {}

    shoukaku.addNode({
        name: cfg.name,
        url: cfg.url,
        auth: cfg.auth,
        secure: cfg.secure,
        group: cfg.group
    });
}

async function attemptReconnect(client, name) {
    const shoukaku = client.manager?.shoukaku;
    if (!shoukaku) {
        return { ok: false, message: "**Error:** The music manager is not available." };
    }

    const live = liveNode(client, name);
    const cfg = configuredNodes(client).find(n => n.name === name);

    if (isNodeConnected(live)) {
        return { ok: true, message: `**\`${name}\` is already connected.**` };
    }

    if (!live && !cfg) {
        return { ok: false, message: `**\`${name}\` is not in the node configuration**, so it cannot be re-added.` };
    }

    const outcomePromise = waitForOutcome(shoukaku, name, 12000);
    let started = false;

    try {
        if (live && (live.state === 0 || live.state === 3)) {
            started = true;
        } else if (live) {
            live.connect();
            started = true;
        } else {
            reAddNode(shoukaku, cfg);
            started = true;
        }
    } catch (err) {
        if (cfg) {
            try {
                reAddNode(shoukaku, cfg);
                started = true;
            } catch (retryErr) {
                return { ok: false, message: `**Failed to reconnect \`${name}\`.**\n> \`${cleanMsg(retryErr)}\`` };
            }
        } else {
            return { ok: false, message: `**Failed to reconnect \`${name}\`.**\n> \`${cleanMsg(err)}\`` };
        }
    }

    if (!started) {
        return { ok: false, message: `**Failed to reconnect \`${name}\`.**` };
    }

    const outcome = await outcomePromise;

    if (outcome.ok || isNodeConnected(liveNode(client, name))) {
        return { ok: true, message: `**\`${name}\` reconnected successfully.**` };
    }

    if (outcome.error) {
        return { ok: false, message: `**Failed to reconnect \`${name}\`.**\n> \`${cleanMsg(outcome.error)}\`` };
    }

    return { ok: false, message: `**\`${name}\` did not come online in time.**\n> It may still be starting up. Try again in a moment.` };
}

async function handle(source, client, isInteraction) {
    if (!client.manager || !client.manager.shoukaku) {
        return source.reply(replyOpts("**Error:** The music manager is not initialized.")).catch(() => {});
    }

    const down = getDisconnectedNodes(client);

    if (!down.length) {
        return source.reply(replyOpts("**All nodes are connected.**\n> There is nothing to reconnect.")).catch(() => {});
    }

    const body =
        `**Select a node to reconnect.**\n` +
        `> Disconnected nodes: \`${down.length}\``;

    const sendOpts = replyOpts(body, [buildSelectRow(down)]);

    let msg;
    if (isInteraction) {
        msg = await source
            .reply({ ...sendOpts, withResponse: true })
            .then(r => r.resource?.message ?? source.fetchReply())
            .catch(() => null);
    } else {
        msg = await source.reply(sendOpts).catch(() => null);
    }

    if (!msg) return;

    const userId = isInteraction ? source.user.id : source.author.id;

    const collector = msg.createMessageComponentCollector({
        filter: i => i.user.id === userId,
        time: 45000,
        max: 1
    });

    collector.on("collect", async i => {
        collector.stop("used");

        if (i.customId !== "nreconnect_select") return;

        const name = i.values[0];

        await i.update(replyOpts(`**Reconnecting to \`${name}\`...**\n> Please wait.`)).catch(() => {});

        const result = await attemptReconnect(client, name).catch(err => ({
            ok: false,
            message: `**Failed to reconnect \`${name}\`.**\n> \`${cleanMsg(err)}\``
        }));

        await i.message.edit(replyOpts(result.message)).catch(() => {});
    });

    collector.on("end", (_, reason) => {
        if (reason === "used") return;

        msg.edit(replyOpts("**Selection expired.**\n> Run the command again to reconnect a node.")).catch(() => {});
    });
}

module.exports = {
    name: "nreconnect",
    aliases: ["nr", "reconnectnode"],
    category: "Owner",
    description: "Reconnect a disconnected Lavalink node via a select menu",
    args: false,
    usage: "",
    owner: true,
    cooldown: 3,
    slashOptions: [],

    async execute(message, args, client) {
        if (!client.owners.includes(message.author.id)) return;
        await handle(message, client, false);
    }
};
