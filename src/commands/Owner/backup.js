const {
    ContainerBuilder,
    TextDisplayBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    SeparatorBuilder,
    MessageFlags
} = require("discord.js");

const archiver = require("archiver");
const fs = require("fs");
const os = require("os");
const path = require("path");

const FOOTER_TEXT = `-# Powered By **[DeskHost](https://discord.gg/WVjdbtSvYB)**`;
const PINK = 0xFCE0E5;

const RETRYABLE_ERRORS = new Set([
    "UND_ERR_SOCKET",
    "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_HEADERS_TIMEOUT",
    "UND_ERR_BODY_TIMEOUT",
    "ECONNRESET",
    "ECONNREFUSED",
    "ETIMEDOUT",
    "EPIPE"
]);

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function isRetryable(error) {
    if (!error) return false;

    const message = String(error.message || "").toLowerCase();
    const name = String(error.name || "");

    return (
        RETRYABLE_ERRORS.has(error.code) ||
        name === "AbortError" ||
        name === "TimeoutError" ||
        message.includes("other side closed") ||
        message.includes("connection reset") ||
        message.includes("socket") ||
        message.includes("network") ||
        message.includes("terminated") ||
        message.includes("aborted") ||
        message.includes("timed out") ||
        message.includes("timeout")
    );
}

async function withRetry(fn, options = {}) {
    const retries = options.retries ?? 3;
    const baseDelay = options.baseDelay ?? 5000;

    let lastError;

    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error;

            if (!isRetryable(error) || attempt >= retries) {
                throw error;
            }

            const delay = Math.min(
                baseDelay * Math.pow(2, attempt),
                30000
            );

            console.warn(
                `[Backup] Discord request failed (${error.code || error.message}). Retrying in ${delay}ms... (${attempt + 1}/${retries})`
            );

            await sleep(delay);
        }
    }

    throw lastError;
}

function getReadableError(error) {
    if (!error) {
        return "Unknown error";
    }

    if (error.code === 50278) {
        return "Discord does not allow the bot to DM this user.";
    }

    if (error.code === "UND_ERR_SOCKET") {
        return "Discord closed the connection while uploading the backup.";
    }

    if (error.code === "ECONNRESET") {
        return "The Discord connection was reset.";
    }

    if (error.code === "ETIMEDOUT") {
        return "The Discord upload timed out.";
    }

    if (error.code === "UND_ERR_CONNECT_TIMEOUT") {
        return "Connection to Discord timed out.";
    }

    if (error.code === "UND_ERR_HEADERS_TIMEOUT") {
        return "Discord took too long to respond.";
    }

    if (error.name === "AbortError") {
        return "The Discord upload timed out before it finished.";
    }

    return error.message || "Unknown error";
}

async function uploadWithFetch(client, channelId, fileBuffer, fileName) {
    const form = new FormData();

    form.append(
        "payload_json",
        JSON.stringify({
            attachments: [
                {
                    id: 0,
                    filename: fileName
                }
            ]
        })
    );

    form.append(
        "files[0]",
        new Blob([fileBuffer]),
        fileName
    );

    const response = await fetch(
        `https://discord.com/api/v10/channels/${channelId}/messages`,
        {
            method: "POST",
            headers: {
                Authorization: `Bot ${client.token}`
            },
            body: form,
            signal: AbortSignal.timeout(120000)
        }
    );

    if (!response.ok) {
        const detail = await response.text();

        throw new Error(
            `Discord API ${response.status}: ${detail}`
        );
    }

    console.log(
        "[Backup] ZIP uploaded successfully."
    );

    return response.json();
}

async function sendBackupFile(dmChannel, backupFile, fileName, client) {
    if (!fs.existsSync(backupFile)) {
        throw new Error("Backup file no longer exists.");
    }

    const fileBuffer = fs.readFileSync(backupFile);

    let lastError;

    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            console.log(
                `[Backup] ZIP upload attempt ${attempt}/4...`
            );

            return await uploadWithFetch(
                client,
                dmChannel.id,
                fileBuffer,
                fileName
            );

        } catch (error) {
            lastError = error;

            if (attempt >= 4) {
                break;
            }

            const delay = Math.min(
                5000 * Math.pow(2, attempt - 1),
                30000
            );

            console.warn(
                `[Backup] ZIP upload failed (${error.code || error.message}). Retrying in ${delay}ms...`
            );

            await sleep(delay);
        }
    }

    throw lastError;
}

module.exports = {
    name: "backup",
    description: "Create a backup of the bot source code",
    category: "Owner",
    owner: true,

    async execute(message, args, client) {
        if (!client.owners.includes(message.author.id)) {
            return;
        }

        if (client.rest && client.rest.options) {
            client.rest.options.timeout = 120000;
        }

        const loadingContainer = new ContainerBuilder().setAccentColor(PINK)
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `### Creating Backup\n-# Archiving the bot source code.`
                )
            )
            .addSeparatorComponents(
                new SeparatorBuilder()
            )
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    `> Please wait while the backup is being created.`
                )
            )
            .addSeparatorComponents(
                new SeparatorBuilder()
            )
            .addTextDisplayComponents(
                new TextDisplayBuilder().setContent(
                    FOOTER_TEXT
                )
            );

        const loading = await message.reply({
            components: [loadingContainer],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: {
                repliedUser: false,
                parse: []
            }
        });

        let backupFile = null;

        try {
            const targetUser = message.author;

            console.log(
                `[Backup] Backup requested by ${targetUser.tag} (${targetUser.id})`
            );

            console.log("[Backup] Creating ZIP...");

            backupFile = await createBackup();

            if (!fs.existsSync(backupFile)) {
                throw new Error("Backup file was not created.");
            }

            const stats = fs.statSync(backupFile);

            if (stats.size <= 0) {
                throw new Error("Backup file is empty.");
            }

            console.log(
                `[Backup] ZIP created: ${(stats.size / 1024 / 1024).toFixed(2)} MB`
            );

            console.log(
                `[Backup] Opening DM with ${targetUser.tag}...`
            );

            const dmChannel = await withRetry(
                () => targetUser.createDM(),
                {
                    retries: 3,
                    baseDelay: 5000
                }
            );

            console.log("[Backup] DM channel ready.");

            const botAvatar = client.user.displayAvatarURL({
                extension: "png",
                size: 256
            });

            const dmHeader = new TextDisplayBuilder()
                .setContent(
                    `### ${client.user.username} Backup\n-# Your latest bot source backup is ready.`
                );

            const dmBody = new TextDisplayBuilder()
                .setContent(
                    `**Backup Completed**\n\n` +
                    `> The complete bot source has been archived into a ZIP file.\n\n` +
                    `**Created**\n` +
                    `> <t:${Math.floor(Date.now() / 1000)}:F>\n\n` +
                    `**Backup Size**\n` +
                    `> ${(stats.size / 1024 / 1024).toFixed(2)} MB\n\n` +
                    `**Requested By**\n` +
                    `> ${targetUser.tag}`
                );

            const dmSection = new SectionBuilder()
                .addTextDisplayComponents(dmBody)
                .setThumbnailAccessory(
                    new ThumbnailBuilder().setURL(botAvatar)
                );

            const dmContainer = new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(dmHeader)
                .addSeparatorComponents(
                    new SeparatorBuilder()
                )
                .addSectionComponents(dmSection)
                .addSeparatorComponents(
                    new SeparatorBuilder()
                )
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `> **Backup attached below.**\n> Keep this file secure because it may contain sensitive bot files.`
                    )
                )
                .addSeparatorComponents(
                    new SeparatorBuilder()
                )
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        FOOTER_TEXT
                    )
                );

            console.log("[Backup] Sending backup information...");

            await withRetry(
                () =>
                    dmChannel.send({
                        components: [dmContainer],
                        flags: MessageFlags.IsComponentsV2
                    }),
                {
                    retries: 3,
                    baseDelay: 5000
                }
            );

            console.log(
                "[Backup] Backup information sent."
            );

            const fileName =
                `mishi_backup_${Date.now()}.zip`;

            const zipMessage = await sendBackupFile(
                dmChannel,
                backupFile,
                fileName,
                client
            );

            if (!zipMessage) {
                throw new Error(
                    "Discord did not return the uploaded ZIP message."
                );
            }

            const successContainer = new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `### Backup Completed\n-# The bot source has been archived successfully.`
                    )
                )
                .addSeparatorComponents(
                    new SeparatorBuilder()
                )
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `> The complete backup has been sent to your DMs as a **.zip** file.\n\n` +
                        `> **File:** \`${fileName}\`\n` +
                        `> **Size:** ${(stats.size / 1024 / 1024).toFixed(2)} MB`
                    )
                )
                .addSeparatorComponents(
                    new SeparatorBuilder()
                )
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        FOOTER_TEXT
                    )
                );

            await loading.edit({
                components: [successContainer],
                flags: MessageFlags.IsComponentsV2
            });

            console.log(
                `[Backup] Backup successfully delivered to ${targetUser.tag}.`
            );

        } catch (error) {
            console.error(
                "[Backup] Backup failed:",
                error
            );

            const errorContainer = new ContainerBuilder().setAccentColor(PINK)
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `### Backup Failed\n-# The backup could not be completed.`
                    )
                )
                .addSeparatorComponents(
                    new SeparatorBuilder()
                )
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `> **Error:** ${getReadableError(error)}`
                    )
                )
                .addSeparatorComponents(
                    new SeparatorBuilder()
                )
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        `> The backup was not delivered.`
                    )
                )
                .addSeparatorComponents(
                    new SeparatorBuilder()
                )
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(
                        FOOTER_TEXT
                    )
                );

            try {
                await loading.edit({
                    components: [errorContainer],
                    flags: MessageFlags.IsComponentsV2
                });
            } catch (editError) {
                console.error(
                    "[Backup] Could not update status:",
                    editError.message
                );
            }
        } finally {
            if (backupFile && fs.existsSync(backupFile)) {
                try {
                    fs.unlinkSync(backupFile);

                    console.log(
                        "[Backup] Local ZIP deleted."
                    );
                } catch (error) {
                    console.warn(
                        "[Backup] Could not delete local ZIP:",
                        error.message
                    );
                }
            }
        }
    }
};

function resolveRootDir() {
    let dir = __dirname;

    for (let i = 0; i < 6; i++) {
        if (fs.existsSync(path.join(dir, "package.json"))) {
            return dir;
        }

        const parent = path.dirname(dir);

        if (parent === dir) {
            break;
        }

        dir = parent;
    }

    return process.cwd();
}

async function createBackup() {
    const rootDir = resolveRootDir();

    const backupPath = path.join(
        os.tmpdir(),
        `mishi_backup_${Date.now()}.zip`
    );

    const output = fs.createWriteStream(
        backupPath
    );

    const archive = archiver("zip", {
        zlib: {
            level: 9
        }
    });

    return new Promise((resolve, reject) => {
        let finished = false;

        const cleanup = () => {
            try {
                if (fs.existsSync(backupPath)) {
                    fs.unlinkSync(backupPath);
                }
            } catch {}
        };

        const fail = error => {
            if (finished) {
                return;
            }

            finished = true;

            cleanup();

            reject(error);
        };

        output.on("close", () => {
            if (finished) {
                return;
            }

            finished = true;

            if (!fs.existsSync(backupPath)) {
                return reject(
                    new Error(
                        "Backup archive was not created."
                    )
                );
            }

            const stats = fs.statSync(
                backupPath
            );

            if (stats.size <= 0) {
                cleanup();

                return reject(
                    new Error(
                        "Backup archive is empty."
                    )
                );
            }

            resolve(
                backupPath
            );
        });

        output.on(
            "error",
            fail
        );

        archive.on(
            "error",
            fail
        );

        archive.on(
            "warning",
            warning => {
                if (warning.code === "ENOENT") {
                    console.warn(
                        `[Backup] Skipping missing file: ${warning.message}`
                    );

                    return;
                }

                fail(warning);
            }
        );

        archive.pipe(
            output
        );

        const srcPath = path.join(
            rootDir,
            "src"
        );

        if (fs.existsSync(srcPath)) {
            archive.directory(
                srcPath,
                "src"
            );
        }

        const addFile = fileName => {
            const filePath = path.join(
                rootDir,
                fileName
            );

            if (!fs.existsSync(filePath)) {
                return;
            }

            archive.file(
                filePath,
                {
                    name: fileName
                }
            );
        };

        addFile(".env");
        addFile("database.db");
        addFile("database.db-shm");
        addFile("database.db-wal");
        addFile("index.js");
        addFile("package.json");
        addFile("Shard.js");
        addFile("config.eps");

        archive.finalize().catch(
            fail
        );
    });
}
