const { inspect } = require('util');

module.exports = {
    name: 'eval',
    category: 'Owner',
    description: 'Evaluates JavaScript code snippets.',
    args: true,
    usage: '<code>',
    owner: true,
    cooldown: 0,

    async execute(message, args, client) {
        let code = args.join(' ');
        if (!code) {
            return message.reply('Please provide code to evaluate.');
        }

        if (code.startsWith('```') && code.endsWith('```')) {
            code = code.replace(/^```(?:js|javascript)?\n/, '').replace(/\n```$/, '');
        }

        const blockedKeywords = [
            'fs', 'path', 'readFileSync', 'writeFileSync', 'token', 
            'readdir', 'unlink', 'rmdir', 'child_process', 'exec', 'spawn', 'process.env'
        ];

        const lowerCode = code.toLowerCase();
        if (blockedKeywords.some(keyword => lowerCode.includes(keyword))) {
            return message.reply('Access to file systems, paths, tokens, and system execution is strictly blocked.');
        }

        try {
            const evaled = await eval(`(async () => { ${code} })()`);

            let output = inspect(evaled, { depth: 0 });

            if (client.token) {
                output = output.replaceAll(client.token, '[REDACTED_TOKEN]');
            }
            output = output.replace(/[a-zA-Z0-9_-]{24}\.[a-zA-Z0-9_-]{6}\.[a-zA-Z0-9_-]{27,}/g, '[REDACTED_TOKEN]');

            if (output.length > 1950) {
                output = output.slice(0, 1950) + '\n... (output truncated)';
            }

            await message.reply(`\`\`\`js\n${output}\n\`\`\``);
        } catch (err) {
            let errorOutput = String(err.message || err);
            if (client.token) {
                errorOutput = errorOutput.replaceAll(client.token, '[REDACTED_TOKEN]');
            }
            await message.reply(`\`\`\`js\n${errorOutput}\n\`\`\``);
        }
    }
};