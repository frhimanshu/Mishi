const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  MessageFlags,
  ComponentType,
  EmbedBuilder,
  WebhookClient,
  Routes
} = require("discord.js");
const axios = require("axios");
const fs = require("fs");
const path = require("path");

const PINK = 0xfce0e5;
const BIO_STORE = path.join(__dirname, "../../data/branding_bios.json");
const PANEL_TIMEOUT = 300000;
const CONFIRM_TIMEOUT = 60000;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const FIELD_LABELS = {
  avatar: "Avatar",
  banner: "Banner",
  bio: "Bio"
};

function text(content) {
  return new TextDisplayBuilder().setContent(content);
}

function notice(title, body) {
  return new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(text(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(text(body));
}

function replyOptions(container) {
  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { repliedUser: false, parse: [] }
  };
}

function ephemeralOptions(container) {
  return {
    components: [container],
    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] }
  };
}

function editOptions(container) {
  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] }
  };
}

function readBioStore() {
  try {
    const value = JSON.parse(fs.readFileSync(BIO_STORE, "utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function getStoredBio(guildId) {
  return readBioStore()[guildId] || null;
}

function saveStoredBio(client, guildId, bio) {
  try {
    const store = readBioStore();
    if (bio) {
      store[guildId] = bio;
    } else {
      delete store[guildId];
    }
    fs.mkdirSync(path.dirname(BIO_STORE), { recursive: true });
    fs.writeFileSync(BIO_STORE, JSON.stringify(store, null, 2));
  } catch (error) {
    client.logger.log(`Branding | Could not save bio | Guild: ${guildId} | ${error.message}`, "error");
  }
}

function memberAsset(guildId, userId, type, hash) {
  if (!hash) return null;
  const extension = hash.startsWith("a_") ? "gif" : "png";
  return `https://cdn.discordapp.com/guilds/${guildId}/users/${userId}/${type}/${hash}.${extension}?size=1024`;
}

function clean(value, max = 120) {
  return String(value).replace(/\s+/g, " ").replace(/`/g, "'").slice(0, max);
}

function show(value) {
  if (value === undefined) return "Unavailable";
  if (value === null) return "Default";
  return clean(value);
}

function assetText(value, url) {
  if (value === undefined) return "Unavailable";
  if (!value) return "Default";
  return url ? `[Custom](${url})` : "Custom";
}

async function fetchProfile(client, guild) {
  try {
    const data = await client.rest.get(Routes.guildMember(guild.id, client.user.id));
    return {
      nick: data.nick || null,
      avatar: data.avatar || null,
      banner: data.banner || null,
      bio: data.bio || getStoredBio(guild.id)
    };
  } catch (error) {
    client.logger.log(`Branding | Could not fetch profile | Guild: ${guild.id} | ${error.message}`, "warn");
    return {
      nick: guild.members.me?.nickname ?? undefined,
      avatar: undefined,
      banner: undefined,
      bio: getStoredBio(guild.id) || undefined
    };
  }
}

function buildMain(client, guild, profile, withButtons) {
  const avatarUrl =
    memberAsset(guild.id, client.user.id, "avatars", profile.avatar) ||
    client.user.displayAvatarURL({ extension: "png", size: 256 });

  const nickLine =
    profile.nick === undefined
      ? "Unavailable"
      : profile.nick
        ? `\`${clean(profile.nick, 32)}\``
        : "Default";

  const body =
    `Customize how **${client.user.username}** looks in **${guild.name}**.\n\n` +
    `**Current Profile**\n` +
    `> **Nickname:** ${nickLine}\n` +
    `> **Bio:** ${assetText(profile.bio, null)}\n` +
    `> **Avatar:** ${assetText(profile.avatar, memberAsset(guild.id, client.user.id, "avatars", profile.avatar))}\n` +
    `> **Banner:** ${assetText(profile.banner, memberAsset(guild.id, client.user.id, "banners", profile.banner))}\n\n` +
    `Press **Customize** to change the profile or **Reset** to restore the defaults.`;

  const container = new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(text("### Bot Branding"))
    .addSeparatorComponents(new SeparatorBuilder())
    .addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(text(body))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(avatarUrl))
    );

  if (withButtons) {
    container
      .addSeparatorComponents(new SeparatorBuilder())
      .addActionRowComponents(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("branding_open")
            .setLabel("Customize")
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId("branding_reset")
            .setLabel("Reset")
            .setStyle(ButtonStyle.Secondary)
        )
      );
  }

  return container;
}

function buildPreview(before, data) {
  const lines = [];
  if (data.nickname) lines.push(`> **Nickname:** \`${show(before.nick)}\` to \`${clean(data.nickname, 32)}\``);
  if (data.bio) lines.push(`> **Bio:** \`${show(before.bio)}\` to \`${clean(data.bio, 190)}\``);
  if (data.avatarUrl) lines.push(`> **Avatar:** [New avatar](${data.avatarUrl})`);
  if (data.bannerUrl) lines.push(`> **Banner:** [New banner](${data.bannerUrl})`);

  const body = `**Changes to apply**\n${lines.join("\n")}\n\nPress **Confirm** to apply these changes.`;

  const container = new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(text("### Confirm Changes"))
    .addSeparatorComponents(new SeparatorBuilder());

  if (data.avatarUrl) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(text(body))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(data.avatarUrl))
    );
  } else {
    container.addTextDisplayComponents(text(body));
  }

  return container
    .addSeparatorComponents(new SeparatorBuilder())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("branding_confirm")
          .setLabel("Confirm")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("branding_cancel")
          .setLabel("Cancel")
          .setStyle(ButtonStyle.Danger)
      )
    );
}

function isValidUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

async function toDataUri(url) {
  const response = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 15000,
    maxContentLength: MAX_IMAGE_BYTES,
    maxBodyLength: MAX_IMAGE_BYTES
  });
  const mime = String(response.headers["content-type"] || "").split(";")[0].trim();
  if (!mime.startsWith("image/")) throw new Error("The link is not an image");
  return `data:${mime};base64,${Buffer.from(response.data).toString("base64")}`;
}

async function getBotMember(guild) {
  return guild.members.me || (await guild.members.fetchMe());
}

async function applyChanges(client, guild, data) {
  const results = [];
  const applied = [];

  if (data.nickname) {
    try {
      const me = await getBotMember(guild);
      await me.setNickname(data.nickname);
      results.push("> **Nickname:** Applied");
      applied.push("nickname");
    } catch (error) {
      results.push(`> **Nickname:** Failed, ${error.message}`);
    }
  }

  const body = {};

  if (data.avatarUrl) {
    try {
      body.avatar = await toDataUri(data.avatarUrl);
    } catch (error) {
      results.push(`> **Avatar:** Failed, ${error.message}`);
    }
  }

  if (data.bannerUrl) {
    try {
      body.banner = await toDataUri(data.bannerUrl);
    } catch (error) {
      results.push(`> **Banner:** Failed, ${error.message}`);
    }
  }

  if (data.bio) body.bio = data.bio;

  const keys = Object.keys(body);
  if (keys.length > 0) {
    try {
      await client.rest.patch(Routes.guildMember(guild.id, "@me"), { body });
      for (const key of keys) {
        results.push(`> **${FIELD_LABELS[key]}:** Applied`);
        applied.push(key);
      }
      if (body.bio) saveStoredBio(client, guild.id, body.bio);
    } catch (error) {
      for (const key of keys) {
        results.push(`> **${FIELD_LABELS[key]}:** Failed, ${error.message}`);
      }
    }
  }

  return { results, applied };
}

async function resetProfile(client, guild) {
  const results = [];
  const applied = [];

  try {
    const me = await getBotMember(guild);
    await me.setNickname(null);
    results.push("> **Nickname:** Reset to default");
    applied.push("nickname");
  } catch (error) {
    results.push(`> **Nickname:** Failed, ${error.message}`);
  }

  try {
    await client.rest.patch(Routes.guildMember(guild.id, "@me"), {
      body: { avatar: null, banner: null, bio: null }
    });
    results.push("> **Avatar:** Reset to default");
    results.push("> **Banner:** Reset to default");
    results.push("> **Bio:** Reset to default");
    applied.push("avatar", "banner", "bio");
    saveStoredBio(client, guild.id, null);
  } catch (error) {
    results.push(`> **Avatar, Banner and Bio:** Failed, ${error.message}`);
  }

  return { results, applied };
}

async function sendLog(client, context) {
  const { action, guild, channel, user, before, after, inputs, results } = context;
  const url = client.config?.Webhooks?.branding;

  if (!url) {
    client.logger.log("Branding | Webhook is not configured, change was not logged", "warn");
    return;
  }

  try {
    const web = new WebhookClient({ url });

    const beforeAvatar = memberAsset(guild.id, client.user.id, "avatars", before.avatar);
    const afterAvatar = memberAsset(guild.id, client.user.id, "avatars", after.avatar);
    const beforeBanner = memberAsset(guild.id, client.user.id, "banners", before.banner);
    const afterBanner = memberAsset(guild.id, client.user.id, "banners", after.banner);

    const lines = [
      `### Branding ${action}`,
      ``,
      `**Server:** \`${guild.name}\` (\`${guild.id}\`)`,
      `**Members:** \`${guild.memberCount}\``,
      `**Channel:** \`${channel?.name ?? "Unknown"}\` (\`${channel?.id ?? "N/A"}\`)`,
      `**Changed By:** \`${user.username}\` (\`${user.id}\`)`,
      `**Time:** <t:${Math.floor(Date.now() / 1000)}:F>`,
      ``,
      `**Nickname**`,
      `> Before: \`${show(before.nick)}\``,
      `> After: \`${show(after.nick)}\``,
      ``,
      `**Bio**`,
      `> Before: \`${show(before.bio)}\``,
      `> After: \`${show(after.bio)}\``,
      ``,
      `**Avatar**`,
      `> Before: ${assetText(before.avatar, beforeAvatar)}`,
      `> After: ${assetText(after.avatar, afterAvatar)}`,
      ``,
      `**Banner**`,
      `> Before: ${assetText(before.banner, beforeBanner)}`,
      `> After: ${assetText(after.banner, afterBanner)}`
    ];

    if (inputs?.avatarUrl || inputs?.bannerUrl) {
      lines.push(``, `**Submitted Links**`);
      if (inputs.avatarUrl) lines.push(`> Avatar: ${inputs.avatarUrl}`);
      if (inputs.bannerUrl) lines.push(`> Banner: ${inputs.bannerUrl}`);
    }

    lines.push(``, `**Results**`, ...results);

    const embed = new EmbedBuilder()
      .setColor(PINK)
      .setDescription(lines.join("\n").slice(0, 4000))
      .setTimestamp();

    if (afterAvatar) embed.setThumbnail(afterAvatar);
    if (afterBanner) embed.setImage(afterBanner);

    await web.send({ embeds: [embed], allowedMentions: { parse: [] } });
  } catch (error) {
    client.logger.log(`Branding | Webhook send failed | ${error.message}`, "error");
  }
}

function resultContainer(title, results) {
  return notice(title, `**Result**\n${results.join("\n")}`);
}

module.exports = {
  name: "branding",
  category: "Config",
  description: "Customize the bot's server profile (avatar, banner, bio, nickname).",
  aliases: ["setprofile", "botprofile", "customize"],
  args: false,
  usage: "",
  userPerms: ["ManageGuild"],
  owner: false,
  cooldown: 5,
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
          return await interaction.editReply(options);
        }
        if (interaction.replied) {
          return await interaction.followUp(options);
        }
        await interaction.reply(options);
        return await interaction.fetchReply();
      }
    };

    return this.execute(interactionWrapper, [], client, client.prefix);
  },

  async execute(message, args, client) {
    const guild = message.guild;

    if (!guild) {
      return message.reply(
        replyOptions(notice("Server Only", "This command can only be used inside a server."))
      );
    }

    const profile = await fetchProfile(client, guild);
    const msg = await message.reply(replyOptions(buildMain(client, guild, profile, true)));

    let finished = false;

    const collector = msg.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: PANEL_TIMEOUT
    });

    const finish = () => {
      finished = true;
      collector.stop();
    };

    const handleCustomize = async (interaction) => {
      const modalId = `branding_modal_${interaction.id}`;
      const modal = new ModalBuilder()
        .setCustomId(modalId)
        .setTitle("Bot Profile Customization");

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("avatar_url")
            .setLabel("Avatar URL")
            .setStyle(TextInputStyle.Short)
            .setRequired(false)
            .setPlaceholder("Direct link to an image")
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("banner_url")
            .setLabel("Banner URL")
            .setStyle(TextInputStyle.Short)
            .setRequired(false)
            .setPlaceholder("Direct link to an image")
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("bio_text")
            .setLabel("Bio | About Me")
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(false)
            .setMaxLength(190)
            .setPlaceholder("Up to 190 characters")
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("nickname_text")
            .setLabel("Nickname")
            .setStyle(TextInputStyle.Short)
            .setRequired(false)
            .setMaxLength(32)
            .setPlaceholder("Up to 32 characters")
        )
      );

      await interaction.showModal(modal);

      let submit;
      try {
        submit = await interaction.awaitModalSubmit({
          time: PANEL_TIMEOUT,
          filter: (i) => i.customId === modalId && i.user.id === message.author.id
        });
      } catch (error) {
        if (error.code !== "InteractionCollectorError") {
          client.logger.log(`Branding | Modal failed | ${error.message}`, "error");
        }
        return;
      }

      const data = {
        avatarUrl: submit.fields.getTextInputValue("avatar_url").trim() || null,
        bannerUrl: submit.fields.getTextInputValue("banner_url").trim() || null,
        bio: submit.fields.getTextInputValue("bio_text").trim() || null,
        nickname: submit.fields.getTextInputValue("nickname_text").trim() || null
      };

      if (!data.avatarUrl && !data.bannerUrl && !data.bio && !data.nickname) {
        return submit.reply(
          ephemeralOptions(notice("Nothing to Change", "Please fill in at least one field."))
        );
      }

      const badLink = [data.avatarUrl, data.bannerUrl].find((link) => link && !isValidUrl(link));
      if (badLink) {
        return submit.reply(
          ephemeralOptions(
            notice("Invalid Link", "The avatar and banner must be direct http or https image links.")
          )
        );
      }

      await submit.deferUpdate().catch((error) => {
        client.logger.log(`Branding | Could not acknowledge the form | ${error.message}`, "warn");
      });

      const before = await fetchProfile(client, guild);
      await msg.edit(editOptions(buildPreview(before, data)));

      const confirmCollector = msg.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: CONFIRM_TIMEOUT,
        filter: (i) =>
          i.user.id === message.author.id &&
          (i.customId === "branding_confirm" || i.customId === "branding_cancel")
      });

      let decided = false;

      confirmCollector.on("collect", async (button) => {
        decided = true;

        if (button.customId === "branding_cancel") {
          await button.update(editOptions(notice("Cancelled", "Branding changes were cancelled.")));
          finish();
          confirmCollector.stop();
          return;
        }

        await button.deferUpdate();

        const startProfile = await fetchProfile(client, guild);
        const { results, applied } = await applyChanges(client, guild, data);
        const endProfile = await fetchProfile(client, guild);

        await button.editReply(editOptions(resultContainer("Branding Updated", results)));

        if (applied.length > 0) {
          await sendLog(client, {
            action: "Customized",
            guild,
            channel: message.channel,
            user: message.author,
            before: startProfile,
            after: endProfile,
            inputs: data,
            results
          });
        }

        finish();
        confirmCollector.stop();
      });

      confirmCollector.on("end", async () => {
        if (decided) return;
        finished = true;
        collector.stop();
        await msg
          .edit(editOptions(notice("Timed Out", "No confirmation was received, so nothing was changed.")))
          .catch(() => null);
      });
    };

    const handleReset = async (interaction) => {
      await interaction.deferUpdate();

      const before = await fetchProfile(client, guild);
      const { results, applied } = await resetProfile(client, guild);
      const after = await fetchProfile(client, guild);

      await interaction.editReply(editOptions(resultContainer("Reset Complete", results)));

      if (applied.length > 0) {
        await sendLog(client, {
          action: "Reset",
          guild,
          channel: message.channel,
          user: message.author,
          before,
          after,
          inputs: null,
          results
        });
      }

      finish();
    };

    collector.on("collect", async (interaction) => {
      if (interaction.user.id !== message.author.id) {
        return interaction
          .reply(
            ephemeralOptions(
              notice("Not Allowed", `Only ${message.author.username} can use these buttons.`)
            )
          )
          .catch(() => null);
      }

      try {
        if (interaction.customId === "branding_open") {
          await handleCustomize(interaction);
        } else if (interaction.customId === "branding_reset") {
          await handleReset(interaction);
        }
      } catch (error) {
        client.logger.log(`Branding | Interaction failed | ${error.stack || error.message}`, "error");

        const failure = notice("Branding Error", "Something went wrong while processing this request.");
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(ephemeralOptions(failure)).catch(() => null);
        } else {
          await interaction.reply(ephemeralOptions(failure)).catch(() => null);
        }
      }
    });

    collector.on("end", async () => {
      if (finished) return;
      const latest = await fetchProfile(client, guild);
      await msg.edit(editOptions(buildMain(client, guild, latest, false))).catch(() => null);
    });
  }
};
