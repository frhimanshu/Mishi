const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  MessageFlags,
  SectionBuilder,
  ThumbnailBuilder
} = require("discord.js");

module.exports = {
  name: "restart",
  category: "Owner",
  aliases: ["reboot"],
  description: "Restart the bot",
  args: false,
  usage: "",
  owner: true,
  slashOptions: [],

  getPlaying(client) {
    return Array.from(client.manager?.players?.values() || []).filter(player => {
      const track = player?.queue?.current || player?.current;
      return !!(track && player?.playing);
    });
  },

  getListeners(guild, player) {
    const voiceId = player?.voiceId || player?.voiceChannelId || player?.voiceChannel?.id;
    if (!voiceId) return 0;
    return guild.members.cache.filter(member =>
      member.voice?.channelId === voiceId && !member.user.bot
    ).size;
  },

  formatDuration(ms) {
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h
      ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      : `${m}:${String(s).padStart(2, "0")}`;
  },

  getTrackText(track) {
    const title = track?.title || "Unknown Track";
    return title.length > 62 ? `${title.slice(0, 59)}...` : title;
  },

  async buildConfirmation(client) {
    const players = this.getPlaying(client);
    const container = new ContainerBuilder();

    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `# Restart Mishi\n-# Review active music sessions before restarting`
      )
    );

    container.addSeparatorComponents(new SeparatorBuilder());

    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        players.length
          ? `**Music is playing in ${players.length} ${players.length === 1 ? "server" : "servers"}.**\n-# Active sessions will be interrupted when the bot restarts.`
          : `**No music is currently playing.**\n-# No active music sessions were detected.`
      )
    );

    if (players.length) {
      container.addSeparatorComponents(new SeparatorBuilder());

      for (const player of players.slice(0, 8)) {
        const guild = client.guilds.cache.get(player.guildId);
        const track = player.queue?.current || player.current;
        if (!guild || !track) continue;

        const icon = guild.iconURL({ extension: "png", size: 128 }) ||
          client.user.displayAvatarURL({ extension: "png", size: 128 });

        const listeners = this.getListeners(guild, player);
        const duration = track.isStream
          ? "LIVE"
          : track.length
            ? this.formatDuration(track.length)
            : "Unknown";

        container.addSectionComponents(
          new SectionBuilder()
            .addTextDisplayComponents(
              new TextDisplayBuilder().setContent(
                `**${guild.name}**\n` +
                `\`${this.getTrackText(track)}\`\n` +
                `Listeners: **${listeners}** • Duration: **${duration}**\n` +
                `Server ID: \`${guild.id}\``
              )
            )
            .setThumbnailAccessory(
              new ThumbnailBuilder().setURL(icon)
            )
        );
      }

      if (players.length > 8) {
        container.addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            `-# +${players.length - 8} more active music ${players.length - 8 === 1 ? "session" : "sessions"}`
          )
        );
      }
    }

    container.addSeparatorComponents(new SeparatorBuilder());

    container.addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("restart_confirm")
          .setLabel("Restart")
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId("restart_cancel")
          .setLabel("Cancel")
          .setStyle(ButtonStyle.Secondary)
      )
    );

    return container;
  },

  buildStatus(text) {
    return new ContainerBuilder()
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`# Restart Mishi\n${text}`)
      )
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`
        )
      );
  },

  async restart(source, client, messageId, channelId, guildId) {
    await source.update({
      components: [
        this.buildStatus(
          `**Restart sequence initialized.**\n-# Saving restart state and preparing the bot to reboot...`
        )
      ],
      flags: MessageFlags.IsComponentsV2
    });

    client.db.reboot.set(Date.now().toString(), {
      messageId,
      channelId,
      guildId
    });

    await client.cluster.respawnAll();
  },

  async slashExecute(interaction, client) {
    if (!client.owners.includes(interaction.user.id)) return;

    await interaction.reply({
      components: [await this.buildConfirmation(client)],
      flags: MessageFlags.IsComponentsV2,
      withResponse: true
    });

    const msg = await interaction.fetchReply();
    const collector = msg.createMessageComponentCollector({
      filter: i => i.user.id === interaction.user.id,
      time: 30000,
      idle: 30000
    });

    collector.on("collect", async i => {
      if (i.customId === "restart_cancel") {
        collector.stop("cancelled");
        return i.update({
          components: [this.buildStatus("**Restart cancelled.**")],
          flags: MessageFlags.IsComponentsV2
        });
      }

      if (i.customId === "restart_confirm") {
        collector.stop("restarting");
        return this.restart(
          i,
          client,
          msg.id,
          interaction.channel.id,
          interaction.guild?.id || null
        );
      }
    });

    collector.on("end", async (_, reason) => {
      if (reason !== "time" && reason !== "idle") return;
      msg.edit({
        components: [this.buildStatus("**Restart confirmation expired.**")]
      }).catch(() => {});
    });
  },

  async execute(message, args, client) {
    if (!client.owners.includes(message.author.id)) return;

    const msg = await message.channel.send({
      components: [await this.buildConfirmation(client)],
      flags: MessageFlags.IsComponentsV2
    }).catch(() => null);

    if (!msg) return;

    const collector = msg.createMessageComponentCollector({
      filter: i => i.user.id === message.author.id,
      time: 30000,
      idle: 30000
    });

    collector.on("collect", async i => {
      if (i.customId === "restart_cancel") {
        collector.stop("cancelled");
        return i.update({
          components: [this.buildStatus("**Restart cancelled.**")],
          flags: MessageFlags.IsComponentsV2
        });
      }

      if (i.customId === "restart_confirm") {
        collector.stop("restarting");
        return this.restart(
          i,
          client,
          msg.id,
          message.channel.id,
          message.guild?.id || null
        );
      }
    });

    collector.on("end", async (_, reason) => {
      if (reason !== "time" && reason !== "idle") return;
      msg.edit({
        components: [this.buildStatus("**Restart confirmation expired.**")]
      }).catch(() => {});
    });
  }
};
