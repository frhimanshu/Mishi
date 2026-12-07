const {
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ButtonBuilder,
    ButtonStyle,
    MessageFlags
} = require("discord.js");

const FOOTER = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const CONNECTED = 1;
const BATCH = 4;
const JOIN_DELAY = 0;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function connectedNodes(client) {
    return [...client.manager.shoukaku.nodes.values()].filter(node => node.state === CONNECTED);
}

function panel(body, rows = []) {
    const container = new ContainerBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent("# Switch Node"))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
        .addSeparatorComponents(new SeparatorBuilder());

    for (const row of rows) container.addActionRowComponents(row);

    return container.addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
}

function buildMenu(nodes) {
    const select = new StringSelectMenuBuilder()
        .setCustomId("switchnode_select")
        .setPlaceholder("Select a node to switch to")
        .addOptions(
            nodes.map(node =>
                new StringSelectMenuOptionBuilder()
                    .setLabel(node.name)
                    .setValue(node.name)
                    .setDescription(`Players: ${node.stats?.players ?? 0} • Playing: ${node.stats?.playingPlayers ?? 0}`)
            )
        );

    const best = new ButtonBuilder()
        .setCustomId("switchnode_best")
        .setLabel("Best Node")
        .setStyle(ButtonStyle.Secondary);

    return {
        body:
            `**Pick a node — every player, and every new one, will use it.**\n` +
            `> Online nodes: \`${nodes.length}\`\n` +
            `-# Or hit **Best Node** to auto-pick the least-loaded one.`,
        rows: [
            new ActionRowBuilder().addComponents(select),
            new ActionRowBuilder().addComponents(best)
        ]
    };
}

function currentNodeName(client) {
    const player = [...client.manager.players.values()][0];
    return player?.node?.name ?? client._pinnedNode ?? null;
}

function bestNode(nodes, currentName) {
    const ranked = [...nodes].sort((a, b) => {
        const loadA = (a.stats?.players ?? 0) + (a.stats?.playingPlayers ?? 0);
        const loadB = (b.stats?.players ?? 0) + (b.stats?.playingPlayers ?? 0);
        if (loadA !== loadB) return loadA - loadB;
        return (a.penalties ?? 0) - (b.penalties ?? 0);
    });

    if (ranked.length > 1 && ranked[0].name === currentName) return ranked[1];
    return ranked[0];
}

function pinNode(client, name) {
    client._pinnedNode = name;

    client.manager.shoukaku.options.nodeResolver = nodes => {
        const target = nodes.get(name);
        if (target && target.state === CONNECTED) return target;

        return [...nodes.values()]
            .filter(node => node.state === CONNECTED)
            .sort((a, b) => a.penalties - b.penalties)[0];
    };
}

async function movePlayer(client, player, nodeName, tally) {
    const guildId = player.guildId;
    const current = player.queue?.current ?? null;
    const queued = [...player.queue];
    const position = player.position ?? 0;
    const volume = player.volume ?? 80;
    const voiceId = player.voiceId;
    const textId = player.textId;
    const resume = !!current && player.playing && !player.paused;

    client._migratingGuilds.add(guildId);

    try {
        await player.destroy().catch(() => {});
        await sleep(JOIN_DELAY);

        const fresh = await client.manager.createPlayer({
            guildId,
            voiceId,
            textId,
            volume,
            deaf: true,
            nodeName
        });

        if (!current) {
            tally.idle++;
            return;
        }

        fresh.queue.add(current);
        for (const track of queued) fresh.queue.add(track);

        if (resume) {
            fresh.data.set("migrating", true);
            await fresh.play();

            const length = current.length ?? 0;
            const seekTo = length > 0 ? Math.min(position, length - 3000) : position;
            if (seekTo > 0) fresh.seek(seekTo).catch(() => {});
        }

        tally.playing++;
    } catch (_) {
        tally.failed++;
    } finally {
        client._migratingGuilds.delete(guildId);
    }
}

async function moveAllPlayers(client, nodeName) {
    const tally = { idle: 0, playing: 0, failed: 0 };
    const players = [...client.manager.players.values()];

    if (!players.length) return tally;

    if (!client._migratingGuilds) client._migratingGuilds = new Set();

    const pending = players.slice();

    const run = async () => {
        while (pending.length) {
            await movePlayer(client, pending.shift(), nodeName, tally);
        }
    };

    await Promise.all(Array.from({ length: Math.min(BATCH, players.length) }, run));

    return tally;
}

async function switchNode(interaction, client, name) {
    const target = connectedNodes(client).find(node => node.name.toLowerCase() === name.toLowerCase());

    if (!target) {
        return interaction
            .update({ components: [panel(`**\`${name}\` isn't available.**\n> It may have gone offline. Try again.`)], flags: MessageFlags.IsComponentsV2 })
            .catch(() => {});
    }

    pinNode(client, target.name);

    const total = client.manager.players.size;

    await interaction
        .update({
            components: [
                panel(
                    total
                        ? `**Switching ${total} player${total === 1 ? "" : "s"} to \`${target.name}\`...**\n-# Playing tracks resume where they left off.`
                        : `**Target set to \`${target.name}\`.**\n-# New players will use this node.`
                )
            ],
            flags: MessageFlags.IsComponentsV2
        })
        .catch(() => {});

    if (!total) return;

    const tally = await moveAllPlayers(client, target.name);

    const summary =
        `**Switched to \`${target.name}\`**\n\n` +
        `> **Idle moved:** \`${tally.idle}\`\n` +
        `> **Playing resumed:** \`${tally.playing}\`\n` +
        `> **Failed:** \`${tally.failed}\`\n\n` +
        `-# New players will use this node too.`;

    return interaction.message
        .edit({ components: [panel(summary)], flags: MessageFlags.IsComponentsV2 })
        .catch(() => {});
}

module.exports = {
    name: "switchnode",
    aliases: ["sn"],
    category: "Owner",
    description: "Switch all players to a different Lavalink node",
    args: false,
    usage: "",
    owner: true,
    slashOptions: [],

    async slashExecute(interaction, client) {
        if (!client.owners.includes(interaction.user.id)) return;
        return this.handle(interaction, client, true);
    },

    async execute(message, args, client) {
        if (!client.owners.includes(message.author.id)) return;
        return this.handle(message, client, false);
    },

    async handle(source, client, isInteraction) {
        const reply = (body, rows = []) =>
            source.reply({ components: [panel(body, rows)], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } });

        if (!client.manager) return reply("**The music manager isn't ready yet.**");

        const nodes = connectedNodes(client);

        if (!nodes.length) return reply("**No nodes are online.**\n> Everything is down right now.");
        if (nodes.length === 1) return reply(`**Only \`${nodes[0].name}\` is online.**\n> There's nothing else to switch to.`);

        const { body, rows } = buildMenu(nodes);

        const sent = isInteraction
            ? await source
                  .reply({ components: [panel(body, rows)], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] }, withResponse: true })
                  .then(r => r.resource?.message ?? source.fetchReply())
            : await reply(body, rows).catch(() => null);

        if (!sent) return;

        const ownerId = isInteraction ? source.user.id : source.author.id;

        const collector = sent.createMessageComponentCollector({
            filter: i => i.user.id === ownerId,
            time: 30000,
            max: 1
        });

        collector.on("collect", async interaction => {
            collector.stop("used");

            const name =
                interaction.customId === "switchnode_select"
                    ? interaction.values[0]
                    : bestNode(nodes, currentNodeName(client))?.name;

            return switchNode(interaction, client, name);
        });

        collector.on("end", (_, reason) => {
            if (reason === "used") return;

            sent.edit({
                components: [panel("**Selection expired.**\n> Run the command again to switch nodes.")],
                flags: MessageFlags.IsComponentsV2
            }).catch(() => {});
        });
    }
};
