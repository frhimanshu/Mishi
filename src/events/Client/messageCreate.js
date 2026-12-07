const {
  PermissionsBitField,
  WebhookClient,
  EmbedBuilder,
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
const cooldowns = new Map();

const PINK = 0xFCE0E5;
const DISCORD_FAQ_URL = "https://support.discord.com";

function buildNotice(title, body, { thumbnail, button, note } = {}) {
  const container = new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder());

  const bodyDisplay = new TextDisplayBuilder().setContent(body);

  if (thumbnail) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(bodyDisplay)
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnail))
    );
  } else {
    container.addTextDisplayComponents(bodyDisplay);
  }

  if (note) {
    container
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(note));
  }

  if (button) {
    container
      .addSeparatorComponents(new SeparatorBuilder())
      .addActionRowComponents(new ActionRowBuilder().addComponents(button));
  }

  return container;
}

function permList(perms) {
  return [].concat(perms).map((perm) => `\`${perm}\``).join(", ");
}

function cooldownBar(progress) {
  const filled = Math.max(0, Math.min(10, Math.round(progress * 10)));
  return "\u2588".repeat(filled) + "\u2591".repeat(10 - filled);
}

module.exports = {
  name: "messageCreate",
  once: false,
  run: async (client, message) => {
    if (message.author.bot || !message.guild) return;
try {
      if (client.automod) client.automod.handleMessage(message);
    } catch (err) {
      console.error(`[AutoMod Error] ${err.message}`);
    }
    const isIgnored = client.db.ignorechannels.get(message.guild.id, message.channel.id);
    if (isIgnored) {
      return;
    }

    let prefix = client.prefix;
    const prefixData = client.db.prefixes.get(message.guild.id);
    if (prefixData?.prefix) prefix = prefixData.prefix;

    const botAvatar = client.user.displayAvatarURL({ extension: "png", size: 256 });

    const mention = new RegExp(`^<@!?${client.user.id}>( |)$`);
    if (message.content.match(mention)) {
      const perms = message.channel.permissionsFor(client.user);
      if (!perms || !perms.has(PermissionsBitField.Flags.SendMessages) || !perms.has(PermissionsBitField.Flags.EmbedLinks)) {
        return;
      }

      const greetContainer = buildNotice(
        `Hey, ${message.author.username}!`,
        `> My prefix for this server is \`${prefix}\`\n` +
        `> *Type \`${prefix}help\` for a list of commands.*`,
        { thumbnail: message.author.displayAvatarURL({ extension: "png", size: 128 }) }
      );

      await message.reply({
        components: [greetContainer],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { repliedUser: false, parse: [] }
      }).catch(() => null);
      return;
    }

    const hasNoPrefix = client.db.noprefix.getGlobal(message.author.id);

    let usedPrefix = '';
    if (message.content.startsWith(prefix)) {
      usedPrefix = prefix;
    } else if (message.content.match(new RegExp(`^<@!?${client.user.id}>`))) {
      usedPrefix = message.content.match(new RegExp(`^<@!?${client.user.id}>`))[0];
    } else if (!hasNoPrefix) {
      return;
    }

    const args = message.content.slice(usedPrefix.length).trim().split(/ +/);
    const commandName = args.shift()?.toLowerCase();
    if (!commandName) return;

    const command = client.commands.get(commandName)
      || client.commands.find(cmd => Array.isArray(cmd.aliases) ? cmd.aliases.includes(commandName) : cmd.aliases === commandName);

    if (!command) return;

    if (usedPrefix.length === 0 && commandName === 'i' && command.name === 'invites') {
      if (args.length > 1 || (args.length === 1 && !/^(<@!?\d+>|\d+)$/.test(args[0]))) {
        return;
      }
    }

    const isBlacklisted = client.db.blacklist.get(message.author.id);
    if (isBlacklisted) {
      const reason = typeof isBlacklisted === "object" && isBlacklisted.reason
        ? String(isBlacklisted.reason).slice(0, 200)
        : "No reason provided";

      const supportButton = client.config.links?.support
        ? new ButtonBuilder().setLabel("Appeal in Support Server").setStyle(ButtonStyle.Link).setURL(client.config.links.support)
        : null;

      const container = new ContainerBuilder()
        .setAccentColor(PINK)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent("### Access Restricted"))
        .addSeparatorComponents(new SeparatorBuilder())
        .addSectionComponents(
          new SectionBuilder()
            .addTextDisplayComponents(
              new TextDisplayBuilder().setContent(
                `You have been **blacklisted** from using **${client.user.username}**, so your commands will not be processed.\n\n` +
                `**Reason**\n> ${reason}`
              )
            )
            .setThumbnailAccessory(new ThumbnailBuilder().setURL(botAvatar))
        )
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            `**User ID:** \`${message.author.id}\`\n` +
            `If you believe this is a mistake, you can appeal in the support server.`
          )
        );

      if (supportButton) {
        container
          .addSeparatorComponents(new SeparatorBuilder())
          .addActionRowComponents(new ActionRowBuilder().addComponents(supportButton));
      }

      const reply = await message.channel.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
      }).catch(() => null);
      if (reply) setTimeout(() => reply.delete().catch(() => { }), 8000);
      return;
    }

    if (!cooldowns.has(command.name)) {
      cooldowns.set(command.name, new Map());
    }

    const now = Date.now();
    const timestamps = cooldowns.get(command.name);
    const cooldownAmount = (command.cooldown || 3) * 1000;

    if (timestamps.has(message.author.id)) {
      const expirationTime = timestamps.get(message.author.id) + cooldownAmount;

      if (now < expirationTime) {
        const remaining = expirationTime - now;
        const progress = 1 - remaining / cooldownAmount;
        const readyAt = Math.ceil(expirationTime / 1000);

        const container = new ContainerBuilder()
          .setAccentColor(PINK)
          .addTextDisplayComponents(new TextDisplayBuilder().setContent("### Slow Down"))
          .addSeparatorComponents(new SeparatorBuilder())
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
              `**${command.name}** is still cooling down, give it a moment.\n\n` +
              `\`${cooldownBar(progress)}\` ${Math.round(progress * 100)}%\n` +
              `> **Ready:** <t:${readyAt}:R>\n` +
              `> **Cooldown:** \`${cooldownAmount / 1000}s\``
            )
          );

        return message.reply({
          components: [container],
          flags: MessageFlags.IsComponentsV2,
          allowedMentions: { repliedUser: false, parse: [] }
        }).then((msg) => {
          setTimeout(() => {
            msg.delete().catch(() => { });
          }, remaining);
        }).catch(() => null);
      }
    }
    timestamps.set(message.author.id, now);
    setTimeout(() => timestamps.delete(message.author.id), cooldownAmount);

    const perms = message.channel.permissionsFor(client.user);
    if (!perms || !perms.has(PermissionsBitField.Flags.SendMessages)) {
      const container = buildNotice(
        "Missing Permissions",
        `I can't run **${command.name}** in <#${message.channel.id}> (**${message.guild.name}**) because I don't have the **Send Messages** permission there.\n\n` +
        `Ask a server admin to grant it, then try again.`,
        { thumbnail: botAvatar }
      );

      return await message.author.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2
      }).catch(() => { });
    }

    if (!perms.has(PermissionsBitField.Flags.EmbedLinks)) {
      const container = buildNotice(
        "Missing Permissions",
        `I can't run **${command.name}** here because I don't have the **Embed Links** permission in this channel.\n\n` +
        `Ask a server admin to grant it, then try again.`,
        { thumbnail: botAvatar }
      );

      return await message.channel.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2
      }).catch(() => { });
    }

    if (command.args && !args.length) {
      const body = command.usage
        ? `**${command.name}** needs some details to work.\n\n` +
          `> **Usage:** \`${prefix}${command.name} ${command.usage}\`\n` +
          `> Text in \`<>\` is required and text in \`[]\` is optional.`
        : `**${command.name}** needs some details to work.\n\n` +
          `> Use \`${prefix}help ${command.name}\` to see how it works.`;

      const container = buildNotice("Missing Arguments", body, { thumbnail: botAvatar });

      return message.channel.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] }
      }).catch(() => null);
    }

    if (command.botPerms && !message.guild.members.me.permissions.has(PermissionsBitField.resolve(command.botPerms || []))) {
      const container = buildNotice(
        "Missing Bot Permissions",
        `I need ${permList(command.botPerms)} to run **${command.name}**.\n\n` +
        `Ask a server admin to grant them in Server Settings under Roles, then try again.`,
        { thumbnail: botAvatar }
      );

      return message.channel.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2
      }).catch(() => null);
    }

    if (command.userPerms && !client.config.ownerID.includes(message.author.id) && !message.member.permissions.has(PermissionsBitField.resolve(command.userPerms || []))) {
      const container = buildNotice(
        "Missing Permissions",
        `You need ${permList(command.userPerms)} to use **${command.name}**.\n\n` +
        `Ask a server admin to grant them, or ask an admin to run it for you.`,
        { thumbnail: botAvatar }
      );

      return message.channel.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2
      }).catch(() => null);
    }

    const { checkBotRank } = require("../../utils/permissionCheck");
    if (command.rank) {
      const hasRank = await checkBotRank(message.author.id, command.rank, client, command.name);
      if (!hasRank) return;
    } else if (command.owner && !client.config.ownerID.includes(message.author.id)) {
      return;
    }

    const player = client.manager.players.get(message.guild.id);
    if (command.player && !player) {
      const container = buildNotice(
        "No Active Player",
        `Nothing is playing in this server right now.\n\n` +
        `Start something with \`${prefix}play <song name>\` and try **${command.name}** again.`,
        { thumbnail: botAvatar }
      );

      return message.channel.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2
      }).catch(() => null);
    }

    if (command.inVoiceChannel && !message.member.voice.channel) {
      const container = buildNotice(
        "Voice Channel Required",
        `You need to be in a voice channel to use **${command.name}**.\n\n` +
        `Join any voice channel in this server and run it again.`,
        { thumbnail: botAvatar }
      );

      return message.channel.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2
      }).catch(() => null);
    }

    if (command.sameVoiceChannel && player && message.member.voice.channel?.id !== player.voiceId) {
      const container = buildNotice(
        "Wrong Voice Channel",
        `I'm already playing in <#${player.voiceId}>.\n\n` +
        `Join that channel to use **${command.name}**.`,
        { thumbnail: botAvatar }
      );

      return message.channel.send({
        components: [container],
        flags: MessageFlags.IsComponentsV2
      }).catch(() => null);
    }

    try {
      await command.execute(message, args, client, prefix);

      if (client.config.Webhooks?.cmdrun) {
        const web = new WebhookClient({ url: client.config.Webhooks.cmdrun });

        const commandlog = new EmbedBuilder()
          .setColor(PINK)
          .setTimestamp()
          .setDescription(
            `### Command Used\n\n` +
            `**Server:** \`${message.guild.name} | ${message.guild.id}\`\n` +
            `**Channel:** \`${message.channel.name} | ${message.channel.id}\`\n` +
            `**Command:** \`${command.name}\`\n` +
            `**Executor:** \`${message.author.tag} | ${message.author.id}\`\n` +
            `**Content:** \`${message.content}\``
          );

        web.send({ embeds: [commandlog] }).catch((err) => {
          client.logger.log(`Command Log | Webhook send failed | ${err.message}`, "error");
        });
      }
    } catch (error) {
      client.logger.log(
        `Command | ${command.name} | ${error.stack || error.message}`,
        "error"
      );

      const faqButton = new ButtonBuilder()
        .setLabel("Discord FAQ")
        .setStyle(ButtonStyle.Link)
        .setURL(DISCORD_FAQ_URL);

      const container = buildNotice(
        "Command Error",
        `Something went wrong while running **${command.name}**.\n\n` +
        `> **Reason:** ${error.message || "Unknown error"}\n` +
        `> **User ID:** \`${message.author.id}\``,
        {
          thumbnail: botAvatar,
          note: `**FAQ:** If this doesn't look like a bot issue, it may be a Discord-side problem. Check the Discord FAQ below.`,
          button: faqButton
        }
      );

      try {
        const perms = message.channel.permissionsFor(client.user);
        if (perms && perms.has(PermissionsBitField.Flags.SendMessages)) {
          if (perms.has(PermissionsBitField.Flags.EmbedLinks)) {
            await message.channel.send({
              components: [container],
              flags: MessageFlags.IsComponentsV2,
              allowedMentions: { parse: [] }
            });
          } else {
            await message.channel.send({
              content: `**Command Error:** ${error.message || "Unknown error"}`,
              allowedMentions: { parse: [] }
            });
          }
        }
      } catch (sendError) {
        if (sendError.code !== 50013) {
          client.logger.log(`Command | Failed to send error message | ${sendError.message}`, "error");
        }
      }
    }
  },
};
