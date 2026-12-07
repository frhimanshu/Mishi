const fs = require("fs");
const path = require("path");

const TEAM_INDEX_FILE = path.join(__dirname, "../../data/team_members.json");

const {
  MessageFlags,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");

module.exports = {
  name: "team",
  description: "Manage the bot team and their ranks.",
  category: "Owner",
  usage: "team <add|remove|deny|allow|show|clear> [user/rank] [rank/command]",
  example: "team add @user Manager | team clear all",
  owner: true,

  async execute(message, args, client) {
    const prefix = client.prefix;
    const validRanks = ["Owner", "Developer", "Manager", "Admin", "Staff", "VIP"];

    const baseName = str => String(str || "")
      .split(":").pop()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

    const getUserId = str => str?.replace(/[<@!>]/g, "");
    const getRankName = str => validRanks.find(r => baseName(r) === baseName(str));
    const getTeamIndex = () => {
      try {
        if (!fs.existsSync(TEAM_INDEX_FILE)) return [];
        const value = JSON.parse(fs.readFileSync(TEAM_INDEX_FILE, "utf8"));
        return Array.isArray(value) ? value.map(String) : [];
      } catch {
        return [];
      }
    };
    const saveTeamIndex = ids => {
      try {
        const dir = path.dirname(TEAM_INDEX_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(TEAM_INDEX_FILE, JSON.stringify([...new Set(ids.map(String))], null, 2));
      } catch {}
    };
    const addTeamMember = async id => {
      const ids = getTeamIndex();
      if (!ids.includes(String(id))) {
        ids.push(String(id));
        saveTeamIndex(ids);
      }
    };
    const removeTeamMember = async id => {
      const ids = getTeamIndex();
      saveTeamIndex(ids.filter(x => String(x) !== String(id)));
    };
    const getConfiguredOwners = () => {
      const values = [client.config?.ownerID, client.config?.owners, client.owners];
      return values.flatMap(value => Array.isArray(value) ? value : value ? [value] : []).map(String);
    };

    const send = container => message.reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { repliedUser: false, parse: [] }
    });

    const result = (title, body) => new ContainerBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(`# ${title}`))
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
      .addSeparatorComponents(new SeparatorBuilder())
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(
        "-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**"
      ));

    if (!args[0]) {
      return send(result(
        "Team Management",
        `**${prefix}team show**\n-# View all team members and their ranks.\n\n` +
        `**${prefix}team add <user> <rank>**\n-# Set a user's primary rank.\n\n` +
        `**${prefix}team remove <user> [rank]**\n-# Remove a user or a specific rank/badge.\n\n` +
        `**${prefix}team allow <user/rank> <command/badge>**\n-# Allow a command or add a rank badge.\n\n` +
        `**${prefix}team deny <user/rank> <command/badge>**\n-# Deny a command or remove a rank badge.\n\n` +
        `**${prefix}team clear [all]**\n-# Reset team permissions, or wipe profiles with \`all\`.`
      ));
    }

    const action = args[0].toLowerCase();

    if (action === "clear") {
      if (args[1]?.toLowerCase() === "all") {
        client.db.profiles.deleteMany();
        client.db.rankPermissions.deleteMany();
        saveTeamIndex([]);
        return send(result("Database Wiped", "**All user profiles and team settings have been deleted.**"));
      }

      client.db.profiles.deleteMany(
        "UPDATE profiles SET rank = 'User', badges = '[]', allowedCommands = '[]', deniedCommands = '[]'"
      );
      client.db.rankPermissions.deleteMany();
      saveTeamIndex([]);
      return send(result(
        "Team Reset",
        "**All team ranks, badges, and permissions have been cleared across all users.**"
      ));
    }

    if (action === "show") {
      const indexed = getTeamIndex();
      const ids = [...new Set([...indexed, ...getConfiguredOwners()])];
      const groups = {};
      validRanks.forEach(rank => groups[rank] = []);

      for (const userId of ids) {
        const profile = await Promise.resolve(client.db.profiles.get(userId)).catch(() => null);
        if (!profile) continue;

        const user = await client.users.fetch(userId).catch(() => null);
        if (!user) continue;

        const ranks = new Set();
        const primary = getRankName(profile.rank);
        if (primary && primary !== "User") ranks.add(primary);

        if (Array.isArray(profile.badges)) {
          for (const badge of profile.badges) {
            const rank = getRankName(badge);
            if (rank && rank !== "User") ranks.add(rank);
          }
        }

        for (const rank of ranks) {
          groups[rank].push({
            user,
            name: user.globalName || user.username,
            id: user.id,
            rank
          });
        }
      }

      const members = [];
      for (const rank of validRanks) {
        for (const member of groups[rank]) members.push(member);
      }

      if (!members.length) {
        return send(result("Bot Team", "**No team members found.**"));
      }

      const perPage = 5;
      const pages = Math.ceil(members.length / perPage);
      let page = 0;

      const build = () => {
        const current = members.slice(page * perPage, page * perPage + perPage);
        const container = new ContainerBuilder()
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
              `# Bot Team\n-# Page ${page + 1} / ${pages} • ${members.length} team entries`
            )
          )
          .addSeparatorComponents(new SeparatorBuilder());

        current.forEach((member, index) => {
          container.addSectionComponents(
            new SectionBuilder()
              .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                  `**${page * perPage + index + 1}. ${member.name}**\n` +
                  `Rank: **${member.rank}**\n` +
                  `ID: \`${member.id}\``
                )
              )
              .setThumbnailAccessory(
                new ThumbnailBuilder().setURL(
                  member.user.displayAvatarURL({ extension: "png", size: 128 })
                )
              )
          );
          if (index < current.length - 1) container.addSeparatorComponents(new SeparatorBuilder());
        });

        return container
          .addSeparatorComponents(new SeparatorBuilder())
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
              "-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**"
            )
          );
      };

      const components = [build()];
      if (pages > 1) {
        components.push(
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("team_prev").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
            new ButtonBuilder().setCustomId("team_next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page === pages - 1),
            new ButtonBuilder().setCustomId("team_close").setLabel("Close").setStyle(ButtonStyle.Danger)
          )
        );
      }

      const reply = await message.reply({
        components,
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { repliedUser: false, parse: [] }
      });

      if (pages > 1) {
        const collector = reply.createMessageComponentCollector({ time: 120000 });
        collector.on("collect", async interaction => {
          if (interaction.user.id !== message.author.id) {
            return interaction.reply({
              components: [result("Team", "**This panel belongs to the command user.**")],
              flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
              allowedMentions: { repliedUser: false, parse: [] }
            }).catch(() => {});
          }
          if (interaction.customId === "team_close") {
            collector.stop("closed");
            return interaction.update({ components: [result("Team", "**Team panel closed.**")] }).catch(() => {});
          }
          if (interaction.customId === "team_prev") page = Math.max(0, page - 1);
          if (interaction.customId === "team_next") page = Math.min(pages - 1, page + 1);
          const updated = [build()];
          updated.push(
            new ActionRowBuilder().addComponents(
              new ButtonBuilder().setCustomId("team_prev").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
              new ButtonBuilder().setCustomId("team_next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page === pages - 1),
              new ButtonBuilder().setCustomId("team_close").setLabel("Close").setStyle(ButtonStyle.Danger)
            )
          );
          await interaction.update({ components: updated }).catch(() => {});
        });
      }
      return;
    }

    const targetId = getUserId(args[1]);
    const targetUser = targetId
      ? await client.users.fetch(targetId).catch(() => null)
      : null;
    const targetRank = getRankName(args[1]);
    const targetType = targetRank ? "rank" : "user";

    if (!targetRank && !targetUser) {
      return send(result("Invalid Target", "**Please provide a valid user or rank.**"));
    }

    if (action === "add") {
      if (targetType === "rank") {
        return send(result("Invalid Usage", "Use `team add <user> <rank>`."));
      }

      const rankName = getRankName(args[2]);
      if (!rankName) {
        return send(result(
          "Invalid Rank",
          `Valid ranks: ${validRanks.map(rank => `\`${rank}\``).join(" • ")}`
        ));
      }

      if (rankName === "Owner" && !client.config?.ownerID?.includes(targetUser.id)) {
        return send(result(
          "Owner Rank Restricted",
          "**Only hardcoded owners from config.json can hold the Owner rank.**"
        ));
      }

      let profile = client.db.profiles.get(targetUser.id);
      if (!profile) {
        profile = {
          userId: targetUser.id,
          badges: [],
          rank: "User",
          allowedCommands: [],
          deniedCommands: []
        };
      }

      const oldRank = profile.rank;
      const specialRanks = ["Owner", "Developer"];

      if (specialRanks.includes(rankName) && specialRanks.includes(oldRank) && rankName !== oldRank) {
        if (!profile.badges.some(b => baseName(b) === baseName(oldRank))) {
          profile.badges.push(oldRank);
        }
      }

      profile.rank = rankName;
      client.db.profiles.set(targetUser.id, profile);
      await addTeamMember(targetUser.id);

      return send(result(
        "Rank Updated",
        `**${targetUser.username}** is now **${rankName}**.\nID: \`${targetUser.id}\``
      ));
    }

    if (action === "remove") {
      if (targetType === "rank") {
        return send(result("Invalid Target", "**Ranks cannot be removed, only users.**"));
      }

      const item = args[2];

      if (!item) {
        client.db.profiles.set(targetUser.id, {
          userId: targetUser.id,
          rank: "User",
          badges: [],
          deniedCommands: [],
          allowedCommands: []
        });
        await removeTeamMember(targetUser.id);
        return send(result(
          "Team Member Removed",
          `**${targetUser.username}** has been removed from the team.\nID: \`${targetUser.id}\``
        ));
      }

      const profile = client.db.profiles.get(targetUser.id);
      if (!profile) {
        return send(result("No Team Data", `**${targetUser.username}** has no team data.`));
      }

      const hash = baseName(item);
      let changed = false;

      if (baseName(profile.rank) === hash) {
        profile.rank = "User";
        changed = true;
      }

      const before = profile.badges.length;
      profile.badges = profile.badges.filter(b => baseName(b) !== hash);
      if (profile.badges.length !== before) changed = true;

      if (!changed) {
        return send(result(
          "Nothing Removed",
          `**${targetUser.username}** does not hold **${item}** as a rank or badge.`
        ));
      }

      client.db.profiles.set(targetUser.id, profile);
      if (profile.rank === "User" && !profile.badges.some(b => getRankName(b))) await removeTeamMember(targetUser.id);
      return send(result(
        "Rank Removed",
        `Removed **${item}** from **${targetUser.username}**.\nID: \`${targetUser.id}\``
      ));
    }

    if (action === "allow" || action === "deny") {
      const item = args[2];
      if (!item) {
        return send(result(
          action === "allow" ? "Allow Permission" : "Deny Permission",
          `**Specify a command or rank badge to ${action}.**`
        ));
      }

      const allow = action === "allow";

      if (targetType === "user") {
        let profile = client.db.profiles.get(targetUser.id);
        if (!profile) {
          profile = {
            userId: targetUser.id,
            badges: [],
            rank: "User",
            allowedCommands: [],
            deniedCommands: []
          };
        }

        const rankBadge = getRankName(item);

        if (rankBadge) {
          if (allow) {
            if (!profile.badges.some(b => baseName(b) === baseName(item))) {
              profile.badges.push(rankBadge);
            }
          } else {
            profile.badges = profile.badges.filter(b => baseName(b) !== baseName(item));
          }
        } else if (allow) {
          profile.deniedCommands = profile.deniedCommands.filter(
            c => c.toLowerCase() !== item.toLowerCase()
          );
          if (!profile.allowedCommands.some(c => c.toLowerCase() === item.toLowerCase())) {
            profile.allowedCommands.push(item.toLowerCase());
          }
        } else {
          profile.allowedCommands = profile.allowedCommands.filter(
            c => c.toLowerCase() !== item.toLowerCase()
          );
          if (!profile.deniedCommands.some(c => c.toLowerCase() === item.toLowerCase())) {
            profile.deniedCommands.push(item.toLowerCase());
          }
        }

        client.db.profiles.set(targetUser.id, profile);
        if (rankBadge || profile.rank !== "User" || profile.badges.some(b => getRankName(b))) await addTeamMember(targetUser.id);
        return send(result(
          allow ? "Permission Allowed" : "Permission Denied",
          `**${item}** ${allow ? "allowed" : "denied"} for **${targetUser.username}**.\nID: \`${targetUser.id}\``
        ));
      }

      let rankPerm = client.db.rankPermissions.get(targetRank);
      if (!rankPerm) {
        rankPerm = { rank: targetRank, allowedCommands: [], deniedCommands: [] };
      }

      if (allow) {
        rankPerm.deniedCommands = rankPerm.deniedCommands.filter(
          c => c.toLowerCase() !== item.toLowerCase()
        );
        if (!rankPerm.allowedCommands.some(c => c.toLowerCase() === item.toLowerCase())) {
          rankPerm.allowedCommands.push(item.toLowerCase());
        }
      } else {
        rankPerm.allowedCommands = rankPerm.allowedCommands.filter(
          c => c.toLowerCase() !== item.toLowerCase()
        );
        if (!rankPerm.deniedCommands.some(c => c.toLowerCase() === item.toLowerCase())) {
          rankPerm.deniedCommands.push(item.toLowerCase());
        }
      }

      client.db.rankPermissions.set(targetRank, rankPerm);
      return send(result(
        allow ? "Rank Permission Allowed" : "Rank Permission Denied",
        `**${item}** ${allow ? "allowed" : "denied"} for all **${targetRank}** members.`
      ));
    }

    return send(result(
      "Unknown Action",
      "Use `show`, `add`, `remove`, `allow`, `deny`, or `clear`."
    ));
  }
};
