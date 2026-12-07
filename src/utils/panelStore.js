const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");
const DATA_FILE = path.join(DATA_DIR, "panels.json");

function ensureFile() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_FILE)) {
        fs.writeFileSync(DATA_FILE, "{}", "utf8");
    }
}

function readAll() {
    ensureFile();
    try {
        const raw = fs.readFileSync(DATA_FILE, "utf8");
        return JSON.parse(raw || "{}");
    } catch (error) {
        console.error("[panelStore] Failed to read panels.json, resetting to empty:", error);
        return {};
    }
}

function writeAll(data) {
    ensureFile();
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
    } catch (error) {
        console.error("[panelStore] Failed to write panels.json:", error);
    }
}

module.exports = {
    get(guildId) {
        const data = readAll();
        return data[guildId];
    },

    set(guildId, value) {
        const data = readAll();
        data[guildId] = value;
        writeAll(data);
        return value;
    },

    delete(guildId) {
        const data = readAll();
        const existed = guildId in data;
        delete data[guildId];
        writeAll(data);
        return existed;
    },

    all() {
        return readAll();
    }
};
