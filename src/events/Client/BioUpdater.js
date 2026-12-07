const { Routes } = require('discord.js');

module.exports = {
    name: "clientReady",
    run: async (client) => {
        const updateBio = async () => {
            try {
                const totalUsers = client.users.cache.size;
                const totalCommands = client.commands.size;

                const formatK = (n) => {
                    if (n >= 1000) return `${Math.floor(n / 1000)}K+`;
                    return n.toString();
                };

                const bio = `@ **mishi**\n` +
            `.**smooth. reliable. aesthetic.**\n` +
            `.**built for ur servers.**\n` + 
             `.**support: https://discord.gg/deskhost**`;         
                await client.application.edit({
                    description: bio
                });

                client.logger.log(`Bot bio updated: ${totalUsers} users, ${totalCommands} commands.`, "ready");
            } catch (error) {
                client.logger.log(`Failed to update bot bio: ${error.message}`, "error");
            }
        };

        await updateBio();

        setInterval(updateBio, 60 * 60 * 1000);
    },
};
