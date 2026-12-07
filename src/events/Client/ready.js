const {
  ActivityType,
  REST,
  Routes,
  PermissionFlagsBits,
  PermissionsBitField,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  MessageFlags,
} = require("discord.js");

const PINK = 0xfce0e5;

module.exports = {
  name: "clientReady",
  run: async (client) => {
    client.logger.log(`${client.user.username} is now online`, "ready");

    const giveawayManager = require("../../utils/giveawayManager");
    giveawayManager.init(client);

 
    const rebootData = client.db.reboot.getAll()[0];
    if (rebootData) {
      client.db.reboot.delete(rebootData.id);
      const channel = client.channels.cache.get(rebootData.channelId);
      if (channel) {
        try {
          const msg = await channel.messages.fetch(rebootData.messageId);
          if (msg) {
            const restartedContainer = new ContainerBuilder()
              .setAccentColor(PINK)
              .addTextDisplayComponents(
                new TextDisplayBuilder().setContent("### Restart Complete"),
              )
              .addSeparatorComponents(new SeparatorBuilder())
              .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                  "Mishi has been successfully restarted.",
                ),
              );

            await msg.edit({
              components: [restartedContainer],
              flags: MessageFlags.IsComponentsV2,
              allowedMentions: { parse: [] },
            });
          }
        } catch (e) { }
      }
    }


    client.invites = new Map();
    for (const [guildId, guild] of client.guilds.cache) {
      try {
        const trackingEnabled = client.db.invitetracking.get(guildId);

        if (!trackingEnabled || !trackingEnabled.status) continue;

        const me = guild.members.me || await guild.members.fetchMe().catch(() => null);
        if (!me || !me.permissions.has(PermissionFlagsBits.ManageGuild)) continue;

        const invites = await guild.invites.fetch().catch(() => null);
        if (!invites) continue;

        const inviteCache = new Map();
        invites.forEach(invite => {
          inviteCache.set(invite.code, {
            uses: invite.uses,
            inviter: invite.inviter
          });
        });
        client.invites.set(guildId, inviteCache);
      } catch (error) {
      }
    }

    client.logger.log(
      `Ready on ${client.guilds.cache.size} servers, for a total of ${client.users.cache.size} users`,
      "ready",
    );

    for (const guild of client.guilds.cache.values()) {
      giveawayManager.syncGiveaways(client, guild).catch(() => { });
    }

    if (client.slashCommands.size > 0) {
      const rest = new REST({ version: "10" }).setToken(client.token);
      try {
        const commands = Array.from(client.slashCommands.values()).map((cmd) => {
          const commandData = {
            name: cmd.name,
            description: cmd.description,
            options: cmd.options || [],
          };

          if (cmd.owner) {
            commandData.default_member_permissions = "8";
            commandData.dm_permission = false;
          } else if (cmd.userPerms && cmd.userPerms.length > 0) {
            try {
              commandData.default_member_permissions = PermissionsBitField.resolve(cmd.userPerms).toString();
            } catch (e) {
              client.logger.log(
                `Slash Commands | Could not resolve permissions for ${cmd.name} | ${e.message}`,
                "error",
              );
            }
          }

          return commandData;
        });

        client.logger.log(`Slash Commands | Deploying ${commands.length} commands`, "cmd");

        await rest.put(Routes.applicationCommands(client.user.id), {
          body: commands,
        });

        client.logger.log(`Slash Commands | Deployed ${commands.length} commands`, "cmd");
      } catch (error) {
        client.logger.log(
          `Slash Commands | Deployment failed | ${error.stack || error.message}`,
          "error",
        );
      }
    } else {
      client.logger.log("Slash Commands | No commands to deploy, slashCommands size is 0", "warn");
    }


    let statusIndex = 0;

    const updatePresence = () => {
      const totalUsers = client.guilds.cache.reduce((acc, guild) => acc + guild.memberCount, 0);
      const totalServers = client.guilds.cache.size;
      const totalShards = client.shard?.count ?? client.ws.shards?.size ?? 1;

      const statuses = [
        { name: "you", type: ActivityType.Listening },
        {
          name: `${totalUsers.toLocaleString()} users & ${totalServers.toLocaleString()} servers`,
          type: ActivityType.Watching,
        },
        { name: `connected with ${totalShards} shards`, type: ActivityType.Watching },
        { name: "mishi", type: ActivityType.Playing },
      ];

      const status = statuses[statusIndex % statuses.length];
      statusIndex++;

      client.user.setPresence({
        status: "idle",
        activities: [status]
      });
    };

    updatePresence();
    setInterval(updatePresence, 60000);
  },
};
