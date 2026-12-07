const {
  WebhookClient,
  EmbedBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  MessageFlags,
} = require("discord.js");
const config = require("../../config.js");
const {
  Webhooks: { guild_join },
  links: { support },
} = config;

const moment = require("moment");

const PINK = 0xfce0e5;

module.exports = {
  name: "guildCreate",
  run: async (client, guild) => {
    const own = await guild.fetchOwner().catch(() => null);

    const vanity = guild.vanityURLCode
      ? `[**Invite Link**](https://discord.gg/${guild.vanityURLCode})`
      : `\`No vanity URL\``;
    try {
      const web = new WebhookClient({ url: guild_join });

      const embed = new EmbedBuilder()
        .setColor(PINK)
        .setThumbnail(guild.iconURL({ size: 1024 }))
        .setDescription(
          `### Joined a Guild\n\n` +
            `**Server Name:** \`${guild.name}\`\n` +
            `**Server ID:** \`${guild.id}\`\n` +
            `**Server Owner:** \`${own?.user?.username || "Unknown"}\` (${own?.id || "N/A"})\n` +
            `**Member Count:** \`${guild.memberCount}\` Members\n` +
            `**Creation Date:** \`${moment.utc(guild.createdAt).format("DD/MMM/YYYY")}\`\n` +
            `**Guild Invite:** ${vanity}\n` +
            `**Total Servers:** \`${client.guilds.cache.size}\``,
        )
        .setTimestamp();

      web.send({ embeds: [embed] }).catch(() => {});
    } catch (error) {
      client.logger.log(
        `Guild Join | Webhook not available | ${error.message}`,
        "warn",
      );
    }

    const giveawayManager = require("../../utils/giveawayManager");
    await giveawayManager.syncGiveaways(client, guild);

    try {
      if (own && own.user) {
        const recipient = own.user;

        const header = new TextDisplayBuilder().setContent(
          `### Thanks for choosing ${client.user.username}`,
        );

        const description = new TextDisplayBuilder().setContent(
          `${client.user.username} has been successfully added to **${guild.name}**.\n\n` +
            `> Your server is all set. Play your favourite music, manage your queue and enjoy high quality playback.\n\n` +
            `Facing an issue or want to know more? Report it at the **[Support Server](${support})** or reach out to the **[Developers](${support})** and we will help you out.`,
        );

        const section = new SectionBuilder()
          .addTextDisplayComponents(description)
          .setThumbnailAccessory(
            new ThumbnailBuilder().setURL(
              client.user.displayAvatarURL({ extension: "png", size: 256 }),
            ),
          );

        const footer = new TextDisplayBuilder().setContent(
          `-# Need help or want to share feedback? Join the support server: ${support}`,
        );

        const buttonRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setLabel("Support Server")
            .setStyle(ButtonStyle.Link)
            .setURL(support),
        );

        const container = new ContainerBuilder()
          .setAccentColor(PINK)
          .addTextDisplayComponents(header)
          .addSeparatorComponents(new SeparatorBuilder())
          .addSectionComponents(section)
          .addSeparatorComponents(new SeparatorBuilder())
          .addTextDisplayComponents(footer)
          .addActionRowComponents(buttonRow);

        await recipient
          .send({
            components: [container],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { parse: [] },
          })
          .catch((err) => {
            client.logger.log(
              `Guild Join | Could not send welcome DM to ${recipient.username} | ${err.message}`,
              "warn",
            );
          });
      }
    } catch (error) {
      client.logger.log(
        `Guild Join | Error sending welcome DM | ${error.message}`,
        "error",
      );
    }
  },
};