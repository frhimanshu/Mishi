const config = require("../config");

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const API_URL = "https://api.spotify.com/v1";

class SpotifyManager {
    constructor() {
        this.clientId = config.SpotifyID || config.spotifyId || null;
        this.clientSecret = config.SpotifySecret || config.spotifySecret || null;
        this.client = null;
        this.appToken = null;
        this.appTokenExpiry = 0;
    }

    attach(client) {
        this.client = client;
        return this;
    }

    normalizeId(discordUserId) {
        const id = String(discordUserId ?? "").trim();

        if (!/^\d{5,32}$/.test(id)) {
            const error = new Error("A valid Discord user id is required.");
            error.code = "INVALID_USER_ID";
            throw error;
        }

        return id;
    }

    ledger() {
        return this.client?.db?.spotifylink || null;
    }

    recall(userId) {
        const store = this.ledger();
        if (!store) return null;

        try {
            return store.get(String(userId)) || null;
        } catch (_) {
            return null;
        }
    }

    save(userId, data) {
        const store = this.ledger();
        if (!store) return;

        try {
            store.set(String(userId), data);
        } catch (_) {}
    }

    forget(userId) {
        const store = this.ledger();
        if (!store) return;

        try {
            store.delete(String(userId));
        } catch (_) {}
    }

    parsePlaylistId(input) {
        const value = String(input || "").trim();
        if (!value) return null;

        let match = value.match(/spotify:playlist:([A-Za-z0-9]+)/);
        if (match) return match[1];

        match = value.match(/open\.spotify\.com\/playlist\/([A-Za-z0-9]+)/i);
        if (match) return match[1];

        match = value.match(/playlist\/([A-Za-z0-9]+)/i);
        if (match) return match[1];

        if (!value.includes("/") && /^[A-Za-z0-9]{10,40}$/.test(value)) return value;

        return null;
    }

    async getAppToken() {
        if (!this.clientId || !this.clientSecret) {
            throw new Error("SpotifyID / SpotifySecret is missing from config.json");
        }

        if (this.appToken && Date.now() < this.appTokenExpiry - 60000) {
            return this.appToken;
        }

        const basic = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64");

        const response = await fetch(TOKEN_URL, {
            method: "POST",
            headers: {
                Authorization: `Basic ${basic}`,
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: "grant_type=client_credentials"
        });

        const raw = await response.text().catch(() => "");
        let data = {};
        try {
            data = raw ? JSON.parse(raw) : {};
        } catch (_) {}

        if (!response.ok) {
            const detail =
                data.error_description ||
                (typeof data.error === "string" ? data.error : null) ||
                (raw ? raw.slice(0, 200).replace(/\s+/g, " ").trim() : null) ||
                `HTTP ${response.status}`;

            const error = new Error(`Spotify token request failed (${response.status}) - ${detail}`);
            error.status = response.status;
            throw error;
        }

        this.appToken = data.access_token;
        this.appTokenExpiry = Date.now() + (data.expires_in ? data.expires_in * 1000 : 3600000);

        return this.appToken;
    }

    async apiGet(path) {
        const token = await this.getAppToken();

        const response = await fetch(`${API_URL}${path}`, {
            headers: { Authorization: `Bearer ${token}` }
        });

        const raw = await response.text().catch(() => "");
        let data = {};
        try {
            data = raw ? JSON.parse(raw) : {};
        } catch (_) {}

        if (!response.ok) {
            const detail =
                data?.error?.message ||
                (typeof data?.error === "string" ? data.error : null) ||
                data?.error_description ||
                (raw ? raw.slice(0, 200).replace(/\s+/g, " ").trim() : null) ||
                `HTTP ${response.status}`;

            const error = new Error(`Spotify API error (${response.status}) - ${detail}`);
            error.status = response.status;
            throw error;
        }

        return data;
    }

    async fetchPlaylistMeta(playlistId) {
        try {
            const data = await this.apiGet(`/playlists/${encodeURIComponent(playlistId)}`);
            return {
                name: data.name || "Playlist",
                coverUrl: data.images?.[0]?.url || null,
                url: data.external_urls?.spotify || `https://open.spotify.com/playlist/${playlistId}`,
                trackCount: data.items?.total ?? data.tracks?.total ?? 0
            };
        } catch (_) {
            return {
                name: "Playlist",
                coverUrl: null,
                url: `https://open.spotify.com/playlist/${playlistId}`,
                trackCount: 0
            };
        }
    }

    async fetchPlaylistTracks(discordUserId, playlistId) {
        const tracks = [];
        const pageSize = 100;
        const maxTracks = 300;
        let offset = 0;

        while (offset < maxTracks) {
            const data = await this.apiGet(
                `/playlists/${encodeURIComponent(playlistId)}/items?limit=${pageSize}&offset=${offset}`
            );

            const items = data.items || [];
            if (!items.length) break;

            for (const entry of items) {
                const track = entry?.item || entry?.track;
                if (!track || track.is_local || !track.name) continue;

                const artists = Array.isArray(track.artists)
                    ? track.artists.map((artist) => artist.name).filter(Boolean)
                    : [];

                tracks.push({
                    id: track.id || null,
                    name: track.name,
                    artist: artists.join(", ") || "Unknown Artist",
                    url: track.external_urls?.spotify || null,
                    duration: track.duration_ms || 0
                });
            }

            if (!data.next || items.length < pageSize) break;
            offset += pageSize;
        }

        return tracks.slice(0, maxTracks);
    }

    getPlaylists(discordUserId) {
        const id = this.normalizeId(discordUserId);
        const record = this.recall(id);

        if (!record || !record.playlists) return [];

        try {
            const list = typeof record.playlists === "string" ? JSON.parse(record.playlists) : record.playlists;
            return Array.isArray(list) ? list : [];
        } catch (_) {
            return [];
        }
    }

    async addPlaylist(discordUserId, input) {
        const id = this.normalizeId(discordUserId);
        const playlistId = this.parsePlaylistId(input);

        if (!playlistId) {
            const error = new Error("That doesn't look like a Spotify playlist link or id.");
            error.code = "BAD_INPUT";
            throw error;
        }

        const meta = await this.fetchPlaylistMeta(playlistId);

        const list = this.getPlaylists(id).filter((playlist) => playlist.id !== playlistId);
        list.unshift({ id: playlistId, name: meta.name, url: meta.url, coverUrl: meta.coverUrl });

        const trimmed = list.slice(0, 25);
        this.save(id, { playlists: JSON.stringify(trimmed), linkedAt: Date.now() });

        return trimmed;
    }

    removePlaylist(discordUserId, playlistId) {
        const id = this.normalizeId(discordUserId);
        const list = this.getPlaylists(id).filter((playlist) => playlist.id !== playlistId);
        this.save(id, { playlists: JSON.stringify(list) });
        return list;
    }

    clearPlaylists(discordUserId) {
        const id = this.normalizeId(discordUserId);
        this.forget(id);
        return [];
    }

    async unlinkAccount(discordUserId) {
        const id = this.normalizeId(discordUserId);
        const had = this.getPlaylists(id).length > 0;

        this.forget(id);

        if (!had) return { ok: false, reason: "not_linked" };

        return { ok: true, profile: { spotifyDisplayName: "Saved playlists" } };
    }
}

module.exports = new SpotifyManager();
