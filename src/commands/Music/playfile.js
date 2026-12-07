const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  MessageFlags
} = require("discord.js");
const { convertTime } = require("../../utils/convert.js");
const { hasAvailableNodes } = require("../../utils/nodeUtils");

const PINK = 0xfce0e5;

const MEDIA_EXTENSIONS = new Set([
  "mp3", "wav", "flac", "ogg", "oga", "opus", "m4a", "aac", "wma", "amr", "aiff",
  "mp4", "m4v", "mkv", "mka", "webm", "weba", "mov", "avi", "wmv", "flv", "3gp", "ts"
]);

function notice(title, body) {
  return new ContainerBuilder()
    .setAccentColor(PINK)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}`))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(body));
}

function ephemeral(container) {
  return {
    components: [container],
    flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] }
  };
}

function edit(container) {
  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] }
  };
}

function getExtension(name) {
  const text = String(name || "");
  const index = text.lastIndexOf(".");
  return index === -1 ? "" : text.slice(index + 1).toLowerCase();
}

function isMediaFile(attachment) {
  const type = String(attachment.contentType || "").toLowerCase();
  if (type.startsWith("audio/") || type.startsWith("video/")) return true;
  return MEDIA_EXTENSIONS.has(getExtension(attachment.name));
}

function formatSize(bytes) {
  if (!bytes) return "Unknown";
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function clean(value, max = 60) {
  return String(value).replace(/`/g, "'").slice(0, max);
}

function buildTrackContainer(track, attachment, position) {
  const title = track.title && track.title !== "Unknown title" ? track.title : attachment.name;
  const duration = track.isStream || !track.length ? "Unknown" : convertTime(track.length);
  const status = position === 0 ? "Now Playing" : `#${position} in queue`;

  const body =
    `**${clean(title, 60)}**\n\n` +
    `> **Status:** ${status}\n` +
    `> **Duration:** ${duration}\n` +
    `> **File:** \`${clean(attachment.name, 40)}\`\n` +
    `> **Size:** ${formatSize(attachment.size)}\n` +
    `> **Source:** Uploaded File`;

  return notice(position === 0 ? "Now Playing" : "Added to Queue", body);
}

module.exports = {
  name: "playfile",
  category: "Music",
  description: "Play an audio or video file from your device.",
  cooldown: 5,

  slashOptions: [
    {
      name: "file",
      description: "The audio or video file to play",
      type: 11,
      required: true
    }
  ],

  async execute(message, args, client, prefix) {
    return message.reply({
      components: [
        notice(
          "Slash Command Only",
          `\`${prefix || client.prefix}playfile\` can only be used as a slash command.\n> Use \`/playfile\` and attach an audio or video file.`
        )
      ],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { repliedUser: false, parse: [] }
    });
  },

  async slashExecute(interaction, client) {
    const guild = interaction.guild;

    if (!guild) {
      return interaction.reply(
        ephemeral(notice("Server Only", "This command can only be used inside a server."))
      );
    }

    const attachment = interaction.options.getAttachment("file", true);

    if (!isMediaFile(attachment)) {
      return interaction.reply(
        ephemeral(
          notice(
            "Not an Audio or Video File",
            `\`${clean(attachment.name, 40)}\` is not an audio or video file.\n> Attach a file such as mp3, wav, flac, ogg, m4a, mp4, mkv or webm.`
          )
        )
      );
    }

    const voiceChannel = interaction.member?.voice?.channel;

    if (!voiceChannel) {
      return interaction.reply(
        ephemeral(notice("Voice Channel Required", "You must be in a voice channel to play a file."))
      );
    }

    const botPermissions = voiceChannel.permissionsFor(guild.members.me);
    if (!botPermissions || !botPermissions.has(["Connect", "Speak"])) {
      return interaction.reply(
        ephemeral(
          notice(
            "Missing Permission",
            `I don't have enough permissions in ${voiceChannel.toString()}.\n> Please grant me \`Connect\` and \`Speak\`.`
          )
        )
      );
    }

    if (!hasAvailableNodes(client.manager)) {
      return interaction.reply(
        ephemeral(
          notice("Music Server Unavailable", "The music server is currently unavailable. Please try again later.")
        )
      );
    }

    let player = client.manager.players.get(guild.id);

    if (player && player.voiceId !== voiceChannel.id) {
      return interaction.reply(
        ephemeral(
          notice(
            "Wrong Voice Channel",
            `I'm already connected to a different voice channel.\n> Join <#${player.voiceId}> to play a file.`
          )
        )
      );
    }

    await interaction.deferReply();

    let createdHere = false;

    try {
      let result;
      let reason = null;

      try {
        result = await client.manager.search(attachment.url, { requester: interaction.user });
      } catch (error) {
        reason = error?.message || null;
        result = { tracks: [] };
      }

      if (!result?.tracks?.length) {
        const detail = reason ? `\n> **Reason:** \`${clean(reason, 120)}\`` : "";

        return interaction.editReply(
          edit(
            notice(
              "Unsupported File",
              `The music server could not load \`${clean(attachment.name, 40)}\`.\n` +
              `> The file format or codec may not be supported, or file playback is disabled on the node.` +
              detail
            )
          )
        );
      }

      const track = result.tracks[0];

      if (!player && client.manager.shoukaku?.players?.has(guild.id)) {
        await client.manager.shoukaku.leaveVoiceChannel(guild.id).catch(() => { });
        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      if (!player) {
        try {
          player = await client.manager.createPlayer({
            guildId: guild.id,
            voiceId: voiceChannel.id,
            textId: interaction.channel.id,
            volume: 80,
            deaf: true
          });
        } catch (createError) {
          const { recreatePlayer } = require("../../utils/playerUtils");
          try {
            player = await recreatePlayer(client, guild.id, voiceChannel.id, interaction.channel.id);
          } catch (retryError) {
            throw new Error(`Voice connection failed: ${createError.message}`);
          }
        }
        createdHere = true;
      } else if (player.textId !== interaction.channel.id) {
        player.textId = interaction.channel.id;
      }

      const queueSize = player.queue.size;
      const busy = player.playing || player.paused;
      const position = queueSize + (busy ? 1 : 0);

      player.queue.add(track);

      try {
        if (!player.playing && !player.paused) await player.play();
      } catch (playError) {
        const { handleSessionError, recreatePlayer } = require("../../utils/playerUtils");

        if (await handleSessionError(playError, player, client)) {
          player = await recreatePlayer(client, guild.id, voiceChannel.id, interaction.channel.id);
          player.queue.add(track);
          await player.play();
        } else {
          throw playError;
        }
      }

      return interaction.editReply(edit(buildTrackContainer(track, attachment, position)));
    } catch (error) {
      client.logger.log(
        `Play File | Failed | Guild: ${guild.id} | ${error.stack || error.message}`,
        "error"
      );

      if (createdHere && player && !player.playing && !player.paused) {
        const { safeDestroyPlayer } = require("../../utils/playerUtils");
        await safeDestroyPlayer(player);
      }

      return interaction
        .editReply(
          edit(
            notice(
              "Playback Error",
              `Could not play \`${clean(attachment.name, 40)}\`.\n> **Reason:** \`${clean(error.message || "Unknown error", 120)}\``
            )
          )
        )
        .catch(() => null);
    }
  }
};
