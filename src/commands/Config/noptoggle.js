const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    MessageFlags
} = require('discord.js');

const FOOTER = '-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**';
const PINK = 0xFCE0E5;
const SESSION_MS = 60 * 1000;

function buildPanel(user, enabled, expired = false) {
    const container = new ContainerBuilder()
        .setAccentColor(PINK)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            expired
                ? `### No Prefix Session Expired\n-# Requested by **${user.username}**`
                : `### No Prefix\n-# Requested by **${user.username}**`
        ))
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            expired
                ? '**Status:** Session Expired\n\nThis control panel has expired. Run `noptoggle` again to open a new one.'
                : `**Status:** ${enabled ? 'Enabled' : 'Disabled'}\n\n${enabled
                    ? '> No Prefix is enabled. You can disable it anytime using the button below.'
                    : '> Enable No Prefix or disable it at any time using the buttons below.'}`
        ));

    if (!expired) {
        container
            .addSeparatorComponents(new SeparatorBuilder())
            .addActionRowComponents(new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('noptoggle_enable').setLabel('Enable').setStyle(ButtonStyle.Success).setDisabled(enabled),
                new ButtonBuilder().setCustomId('noptoggle_disable').setLabel('Disable').setStyle(ButtonStyle.Danger).setDisabled(!enabled)
            ));
    }

    return container
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(FOOTER));
}

async function isEnabled(client, userId) {
    const db = client.db.noprefix;
    const globalEntry = await db.getGlobal(userId);
    if (globalEntry) return true;
    const entry = await db.get(userId, 'GLOBAL');
    return !!entry?.noprefix;
}

async function setEnabled(client, userId, enabled) {
    const db = client.db.noprefix;
    if (enabled) {
        await db.set(userId, 'GLOBAL', true, null);
        return;
    }
    if (typeof db.deleteMany === 'function') {
        await db.deleteMany({ userId, guildId: 'GLOBAL' });
        return;
    }
    await db.set(userId, 'GLOBAL', false, null);
}

function expiredPanel(response, user) {
    return response.edit({
        components: [buildPanel(user, false, true)],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { repliedUser: false, parse: [] }
    }).catch(() => {});
}

function attachCollector(response, user, client) {
    const collector = response.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: SESSION_MS,
        filter: interaction => interaction.user.id === user.id
    });

    collector.on('collect', async interaction => {
        try {
            const enabled = interaction.customId === 'noptoggle_enable';
            await setEnabled(client, user.id, enabled);
            await interaction.update({
                components: [buildPanel(user, enabled)],
                flags: MessageFlags.IsComponentsV2,
                allowedMentions: { repliedUser: false, parse: [] }
            });
        } catch (error) {
            console.error('No Prefix toggle error:', error);
            const reply = { content: 'Could not update No Prefix. Please try again.', ephemeral: true, allowedMentions: { parse: [] } };
            if (interaction.deferred || interaction.replied) await interaction.followUp(reply).catch(() => {});
            else await interaction.reply(reply).catch(() => {});
        }
    });

    collector.on('end', () => expiredPanel(response, user));
}

module.exports = {
    name: 'noptoggle',
    aliases: ['nptoggle', 'noprefix'],
    category: 'Config',
    description: 'Enable or disable No Prefix.',
    cooldown: 5,
    slashOptions: [],
    async slashExecute(interaction, client) {
        const user = interaction.user;
        const response = await interaction.reply({
            components: [buildPanel(user, await isEnabled(client, user.id))],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] },
            fetchReply: true
        });
        attachCollector(response, user, client);
    },
    async execute(message, args, client) {
        const user = message.author;
        const response = await message.reply({
            components: [buildPanel(user, await isEnabled(client, user.id))],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { repliedUser: false, parse: [] }
        });
        attachCollector(response, user, client);
    }
};
