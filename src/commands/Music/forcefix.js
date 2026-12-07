const {
    MessageFlags,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder
} = require("discord.js");
const { safeDestroyPlayer } = require("../../utils/playerUtils");
const { convertTime } = require("../../utils/convert.js");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

function header(requestedBy) {
    return new TextDisplayBuilder()
        .setContent(`### Force Fix\n-# Requested by **${requestedBy}**`);
}

function buildContainer(bodyContent, requestedBy) {
    return new ContainerBuilder().setAccentColor(PINK)
        .addTextDisplayComponents(header(requestedBy))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyContent))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));
}

module.exports = {
    name: "forcefix",
    category: "Music",
    aliases: ["fix"],
    cooldown: 20,
    description: "Force fix music bot issues (not playing/not joining VC)",
    args: false,
    usage: "",
    userPerms: [],
    botPerms: [],
    owner: false,
    player: false,
    inVoiceChannel: true,
    sameVoiceChannel: false,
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
                } else if (interaction.replied) {
                    return await interaction.followUp(options);
                } else {
                    return await interaction.reply(options);
                }
            },
        };

        const args = [];
        if (interaction.options) {
            const options = interaction.options.data;
            for (const option of options) {
                if (option.value !== undefined) {
                    args.push(option.value.toString());
                }
            }
        }

        const prefix = client.prefix;
        return this.execute(interactionWrapper, args, client, prefix);
    },

    async execute(message, args, client, prefix) {
        const guildId = message.guild.id;
        const member = message.member;
        const requestedBy = message.author.username;

        if (!member?.voice?.channel) {
            return message.reply({
                components: [buildContainer(`> You need to be in a voice channel to use this command.`, requestedBy)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        }

        const voiceChannel = member.voice.channel;

        const statusMsg = await message.reply({
            components: [buildContainer(`> Please wait while ${client.user.username} is being fixed...`, requestedBy)],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });

        try {
            const resume = await fullFix(client, guildId, voiceChannel);

            let body =
                `> ${client.user.username} has been force fixed successfully.\n\n` +
                `> **Action:** \`full\``;

            if (resume) {
                const title = String(resume.title || "Unknown").replace(/`/g, "'").slice(0, 50);

                if (resume.status === "resumed") {
                    body += `\n> **Resumed:** \`${title}\` from \`${convertTime(resume.position)}\``;
                } else if (resume.status === "restored") {
                    body += `\n> **Restored:** \`${title}\` and the queue, it was paused so playback was not started.`;
                } else {
                    body += `\n> **Resume:** Could not resume playback, please play the song again.`;
                }
            }

            await statusMsg.edit({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2
            });

        } catch (error) {
            console.error("Force fix error:", error);

            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            const body =
                `> Failed to fix ${client.user.username}. Please try again or contact support.\n\n` +
                `> **Error:** \`${errorMessage}\``;

            await statusMsg.edit({
                components: [buildContainer(body, requestedBy)],
                flags: MessageFlags.IsComponentsV2
            });
        }
    },
};

async function fullFix(client, guildId, voiceChannel) {
    const existingPlayer = client.manager.players.get(guildId);

    const snapshot = existingPlayer?.queue?.current
        ? {
            currentTrack: existingPlayer.queue.current,
            queueTracks: [...existingPlayer.queue],
            position: existingPlayer.position ?? 0,
            isPlaying: existingPlayer.playing && !existingPlayer.paused,
            volume: existingPlayer.volume ?? 80,
            textId: existingPlayer.textId
        }
        : null;

    if (!snapshot) {
        await runFix(client, guildId, voiceChannel);
        return null;
    }

    if (!client._migratingGuilds) client._migratingGuilds = new Set();
    client._migratingGuilds.add(guildId);

    try {
        await runFix(client, guildId, voiceChannel);
        return await resumeSnapshot(client, guildId, voiceChannel, snapshot);
    } finally {
        client._migratingGuilds.delete(guildId);
    }
}

async function resumeSnapshot(client, guildId, voiceChannel, snapshot) {
    const result = {
        status: "failed",
        title: snapshot.currentTrack.title,
        position: 0
    };

    try {
        const newPlayer = await client.manager.createPlayer({
            guildId,
            voiceId: voiceChannel.id,
            textId: snapshot.textId,
            volume: snapshot.volume,
            deaf: true
        });

        newPlayer.queue.add(snapshot.currentTrack);
        for (const track of snapshot.queueTracks) newPlayer.queue.add(track);

        if (!snapshot.isPlaying) {
            result.status = "restored";
            return result;
        }

        newPlayer.data.set("migrating", true);
        await newPlayer.play();

        const trackLength = snapshot.currentTrack.length ?? 0;
        const safePosition = trackLength > 0
            ? Math.min(snapshot.position, trackLength - 3000)
            : snapshot.position;

        if (safePosition > 0) {
            await newPlayer.seek(safePosition);
            result.position = safePosition;
        }

        result.status = "resumed";
    } catch (error) {
        client.logger.log(`Force Fix | Resume failed | Guild: ${guildId} | ${error.message}`, "error");
    }

    return result;
}

async function runFix(client, guildId, voiceChannel) {
    const existingPlayer = client.manager.players.get(guildId);

    if (existingPlayer) {
        try {
            await safeDestroyPlayer(existingPlayer);
        } catch {
        }
    }

    try {
        const guild = client.guilds.cache.get(guildId);
        if (guild?.members?.me?.voice?.channel) {
            await guild.members.me.voice.setChannel(null);
        }
    } catch {
    }

    await delay(3000);

    try {
        const guild = client.guilds.cache.get(guildId);
        if (guild && voiceChannel && guild.members.me) {
            try {
                await guild.members.me.voice.setChannel(voiceChannel);
            } catch (voiceError) {
                console.log(`Could not rejoin voice channel: ${voiceError.message}`);
            }
        }
    } catch (rejoinError) {
        console.log(`Rejoin error: ${rejoinError.message}`);
    }

    await delay(2000);

    try {
        if (client.user) {
            await client.rest.patch(`/guilds/${guildId}/voice-states/${client.user.id}`, {
                body: {
                    channel_id: voiceChannel.id,
                    suppress: false,
                    request_to_speak_timestamp: null,
                },
            });
        }
    } catch {
    }
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
