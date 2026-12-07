const {
    ContainerBuilder,
    TextDisplayBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    SeparatorBuilder,
    MediaGalleryBuilder,
    MediaGalleryItemBuilder,
    MessageFlags
} = require('discord.js');

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

const premiumTypes = {
    0: 'None',
    1: 'Nitro Classic',
    2: 'Nitro',
    3: 'Nitro Basic'
};

module.exports = {
    name: 'profile',
    aliases: ['pr'],
    description: "Displays a user's profile card.",
    category: 'Information',
    slashOptions: [
        {
            name: 'user',
            description: 'The user whose profile you want to see',
            type: 6,
            required: false
        }
    ],

    async slashExecute(interaction, client) {
        const user = interaction.options.getUser('user') || interaction.user;
        const messageMock = {
            guild: interaction.guild,
            channel: interaction.channel,
            author: interaction.user,
            member: interaction.member,
            mentions: {
                users: new Map([[user.id, user]])
            },
            reply: async (options) => {
                if (interaction.deferred) return interaction.editReply(options);
                if (interaction.replied) return interaction.followUp(options);
                return interaction.reply(options);
            }
        };
        return this.execute(messageMock, [user.id], client);
    },

    async execute(message, args, client) {
        let targetUser;
        try {
            targetUser = message.mentions?.users?.first()
                || (args[0] && await client.users.fetch(args[0]).catch(() => null))
                || message.author;
        } catch {
            targetUser = message.author;
        }

        const user = await client.users.fetch(targetUser.id, { force: true }).catch(() => targetUser);

        const profileData = client.db.profiles.get(user.id);
        const npData = client.db.noprefix.getGlobal(user.id);

        const rank = profileData?.rank ?? 'User';
        const bio = profileData?.bio ?? 'No bio is set.';
        const hasNp = !!npData && (!npData.expiresAt || new Date(npData.expiresAt).getTime() > Date.now());

        const createdTimestamp = Math.floor(user.createdTimestamp / 1000);
        const nitroStatus = premiumTypes[user.premiumType ?? 0] ?? 'None';

        const header = new TextDisplayBuilder()
            .setContent(`### ${user.username}'s Profile\n-# Requested by **${message.author.username}**`);

        const infoBody = new TextDisplayBuilder()
            .setContent(
                `**Profile Information**\n` +
                `> **User:** ${user}\n` +
                `> **User ID:** ${user.id}\n` +
                `> **Created:** <t:${createdTimestamp}:F>\n` +
                `> **Nitro:** ${nitroStatus}\n` +
                `> **NoPrefix:** ${hasNp ? 'Granted' : 'Not Granted'}`
            );

        const badges = [];
        if (rank && rank.toLowerCase().trim() !== 'user') badges.push(rank);
        if (hasNp) badges.push('No Prefix');
        if (profileData?.badges && Array.isArray(profileData.badges)) {
            profileData.badges.forEach(b => badges.push(b));
        }

        const infoSection = new SectionBuilder()
            .addTextDisplayComponents(infoBody)
            .setThumbnailAccessory(
                new ThumbnailBuilder().setURL(user.displayAvatarURL({ extension: 'png', size: 256 }))
            );

        const bioBody = new TextDisplayBuilder()
            .setContent(`> **Bio:** ${bio}`);

        const badgesBody = new TextDisplayBuilder()
            .setContent(
                `**Badges Achieved**\n` +
                (badges.length > 0
                    ? badges.map(b => `> • *__${b}__*`).join('\n')
                    : `> No badges achieved yet.`)
            );

        const container = new ContainerBuilder()
            .setAccentColor(PINK)
            .addTextDisplayComponents(header)
            .addSeparatorComponents(new SeparatorBuilder())
            .addSectionComponents(infoSection)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(bioBody)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(badgesBody)
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER_TEXT));

        const components = [container];

        const bannerURL = user.bannerURL({ extension: 'png', size: 1024 });
        if (bannerURL) {
            const bannerHeader = new TextDisplayBuilder()
                .setContent(`**Banner**`);

            const bannerContainer = new ContainerBuilder()
                .setAccentColor(PINK)
                .addTextDisplayComponents(bannerHeader)
                .addSeparatorComponents(new SeparatorBuilder())
                .addMediaGalleryComponents(
                    new MediaGalleryBuilder().addItems(
                        new MediaGalleryItemBuilder().setURL(bannerURL)
                    )
                );

            components.push(bannerContainer);
        }

        return message.reply({
            components,
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
    }
};