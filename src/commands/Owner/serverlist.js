const {
  MessageFlags,
  ButtonBuilder,
  ActionRowBuilder,
  ButtonStyle,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SectionBuilder,
  ThumbnailBuilder
} = require("discord.js");

module.exports = {
  name: "serverlist",
  category: "Owner",
  description: "Listing Of Servers",
  aliases: ["sl", "servers"],
  args: false,
  usage: "",
  permission: [],
  owner: true,
  slashOptions: [],

  async getGuildData(client, guilds) {
    return Promise.all(guilds.map(async (guild) => {
      let owner = guild.members.cache.get(guild.ownerId)?.user;
      if (!owner) owner = await client.users.fetch(guild.ownerId).catch(() => null);
      const player = client.manager?.players?.get(guild.id);
      const track = player?.queue?.current || player?.current;
      const playing = !!(player && (player.playing || player.paused === false) && track);
      return {
        guild,
        owner,
        player,
        track,
        playing
      };
    }));
  },

  createMusicText(data) {
    if (!data.playing || !data.track) return "Music: **Nothing playing**";
    const title = data.track.title || "Unknown Track";
    const duration = data.track.isStream ? "LIVE" : data.track.length ? this.formatDuration(data.track.length) : null;
    return `Music: **${title.length > 55 ? `${title.slice(0, 52)}...` : title}**${duration ? ` • \`${duration}\`` : ""}`;
  },

  formatDuration(ms) {
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
  },

  async buildContainer(client, data, page, pages) {
    const start = page * 5;
    const current = data.slice(start, start + 5);
    const container = new ContainerBuilder();

    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `# ${client.user.username} Server List\n-# Page ${page + 1} / ${pages} • ${data.length} servers`
      )
    );

    container.addSeparatorComponents(new SeparatorBuilder());

    for (let i = 0; i < current.length; i++) {
      const item = current[i];
      const guild = item.guild;
      const owner = item.owner;
      const icon = guild.iconURL({ extension: "png", size: 128 }) || client.user.displayAvatarURL({ extension: "png", size: 128 });
      const ownerName = owner?.username || owner?.globalName || "Unknown User";
      const ownerId = guild.ownerId || owner?.id || "Unknown";
      const music = this.createMusicText(item);

      container.addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
              `**${start + i + 1}. ${guild.name}**\n` +
              `ID: \`${guild.id}\`\n` +
              `Owner: **${ownerName}** • \`${ownerId}\`\n` +
              `Members: **${guild.memberCount.toLocaleString()}**\n` +
              music
            )
          )
          .setThumbnailAccessory(
            new ThumbnailBuilder().setURL(icon)
          )
      );

      if (i < current.length - 1) container.addSeparatorComponents(new SeparatorBuilder());
    }

    container.addSeparatorComponents(new SeparatorBuilder());
    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`)
    );

    return container;
  },

  createButtons(page, pages) {
    return new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("serverlist_home")
        .setLabel("Home")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page === 0),
      new ButtonBuilder()
        .setCustomId("serverlist_prev")
        .setLabel("Previous")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page === 0),
      new ButtonBuilder()
        .setCustomId("serverlist_next")
        .setLabel("Next")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page === pages - 1),
      new ButtonBuilder()
        .setCustomId("serverlist_close")
        .setLabel("Close")
        .setStyle(ButtonStyle.Danger)
    );
  },

  async slashExecute(interaction, client) {
    if (!client.owners.includes(interaction.user.id)) return;

    const guilds = Array.from(client.guilds.cache.values()).sort((a, b) => b.memberCount - a.memberCount);
    if (!guilds.length) {
      return interaction.reply({
        components: [new ContainerBuilder().addTextDisplayComponents(
          new TextDisplayBuilder().setContent(`**${client.emoji.info} No servers found.**`)
        )],
        flags: MessageFlags.IsComponentsV2
      });
    }

    const data = await this.getGuildData(client, guilds);
    const pages = Math.ceil(data.length / 5);
    let page = 0;

    const render = async () => [
      await this.buildContainer(client, data, page, pages),
      this.createButtons(page, pages)
    ];

    await interaction.reply({
      components: await render(),
      flags: MessageFlags.IsComponentsV2
    });

    const msg = await interaction.fetchReply();
    const collector = msg.createMessageComponentCollector({
      time: 300000,
      idle: 60000
    });

    collector.on("collect", async (i) => {
      if (i.user.id !== interaction.user.id) {
        return i.reply({
          components: [new ContainerBuilder().addTextDisplayComponents(
            new TextDisplayBuilder().setContent(`**${client.emoji.cross} This server list belongs to ${interaction.user.username}.**`)
          )],
          flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
          allowedMentions: { repliedUser: false, parse: [] }
        });
      }

      if (i.customId === "serverlist_close") {
        collector.stop("closed");
        return i.message.delete().catch(() => {});
      }

      if (i.customId === "serverlist_home") page = 0;
      if (i.customId === "serverlist_prev") page = Math.max(0, page - 1);
      if (i.customId === "serverlist_next") page = Math.min(pages - 1, page + 1);

      await i.update({
        components: await render(),
        flags: MessageFlags.IsComponentsV2
      });
    });

    collector.on("end", async () => {
      if (collector.endReason === "closed") return;
      msg.edit({ components: [await this.buildContainer(client, data, page, pages)] }).catch(() => {});
    });
  },

  async execute(message, args, client) {
    if (!client.owners.includes(message.author.id)) return;

    const guilds = Array.from(client.guilds.cache.values()).sort((a, b) => b.memberCount - a.memberCount);
    if (!guilds.length) {
      return message.reply({
        components: [new ContainerBuilder().addTextDisplayComponents(
          new TextDisplayBuilder().setContent(`**${client.emoji.info} No servers found.**`)
        )],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { repliedUser: false, parse: [] }
      });
    }

    const data = await this.getGuildData(client, guilds);
    const pages = Math.ceil(data.length / 5);
    let page = 0;

    const render = async () => [
      await this.buildContainer(client, data, page, pages),
      this.createButtons(page, pages)
    ];

    const msg = await message.channel.send({
      components: await render(),
      flags: MessageFlags.IsComponentsV2
    });

    const collector = msg.createMessageComponentCollector({
      time: 300000,
      idle: 60000
    });

    collector.on("collect", async (i) => {
      if (i.user.id !== message.author.id) {
        return i.reply({
          components: [new ContainerBuilder().addTextDisplayComponents(
            new TextDisplayBuilder().setContent(`**${client.emoji.cross} This server list belongs to ${message.author.username}.**`)
          )],
          flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
          allowedMentions: { repliedUser: false, parse: [] }
        });
      }

      if (i.customId === "serverlist_close") {
        collector.stop("closed");
        return i.message.delete().catch(() => {});
      }

      if (i.customId === "serverlist_home") page = 0;
      if (i.customId === "serverlist_prev") page = Math.max(0, page - 1);
      if (i.customId === "serverlist_next") page = Math.min(pages - 1, page + 1);

      await i.update({
        components: await render(),
        flags: MessageFlags.IsComponentsV2
      });
    });

    collector.on("end", async () => {
      if (collector.endReason === "closed") return;
      msg.edit({ components: [await this.buildContainer(client, data, page, pages)] }).catch(() => {});
    });
  }
};
