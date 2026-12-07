const LastFM = require("./lastfm");

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MISS_TTL_MS = 10 * 60 * 1000;
const TIMED_OUT = Symbol("timed_out");
const CACHE_LIMIT = 300;
const RESOLVE_TIMEOUT_MS = 4000;
const MIN_QUERY_MATCH = 0.5;
const INDIAN_WEIGHT_MIN = 30;
const INDIAN_SHARE_MIN = 0.25;

const INDIAN_TAGS = new Set([
  "indian", "indian music", "indian pop", "indipop", "bollywood", "hindi", "hindi pop",
  "desi", "desi hip hop", "indian hip hop", "punjabi", "bhangra", "haryanvi", "bhojpuri",
  "rajasthani", "tamil", "telugu", "malayalam", "kannada", "bengali", "marathi", "gujarati",
  "filmi", "tollywood", "kollywood", "mollywood", "sandalwood", "south indian", "hindustani",
  "carnatic", "indian classical", "ghazal", "qawwali"
]);

const INDIAN_QUERY_WORDS = new Set([
  "indian", "hindi", "bollywood", "punjabi", "tamil", "telugu", "malayalam", "kannada",
  "bengali", "marathi", "gujarati", "bhojpuri", "haryanvi", "desi"
]);

const INDIAN_SCRIPT = /[\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0A80-\u0AFF\u0B00-\u0B7F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/;

const QUERY_STOPWORDS = new Set(["official", "video", "audio", "lyrics", "lyric", "song", "full", "hd", "music", "new"]);

const NOISE_WORDS = [
  "cover", "remix", "karaoke", "instrumental", "slowed", "reverb", "sped up", "speed up",
  "8d", "lofi", "lo-fi", "mashup", "nightcore", "acoustic", "live", "unplugged", "reprise"
];

const cache = new Map();

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function queryTokens(query) {
  return normalize(query)
    .split(" ")
    .filter((token) => token && !QUERY_STOPWORDS.has(token));
}

function matchScore(query, artist, title) {
  const tokens = queryTokens(query);
  if (!tokens.length) return 0;

  const candidate = new Set(normalize(`${artist} ${title}`).split(" "));
  const hits = tokens.filter((token) => candidate.has(token)).length;

  return hits / tokens.length;
}

function hasIndianHint(query) {
  if (INDIAN_SCRIPT.test(query)) return true;
  return normalize(query).split(" ").some((word) => INDIAN_QUERY_WORDS.has(word));
}

function classifyTags(tags) {
  const total = tags.reduce((sum, tag) => sum + tag.count, 0);
  if (total <= 0) return null;

  const indian = tags
    .filter((tag) => INDIAN_TAGS.has(tag.name))
    .reduce((sum, tag) => sum + tag.count, 0);

  return indian >= INDIAN_WEIGHT_MIN || indian / total >= INDIAN_SHARE_MIN ? "Indian" : "Foreign";
}

function withTimeout(promise, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(TIMED_OUT), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(TIMED_OUT);
      }
    );
  });
}

function remember(key, value) {
  if (cache.size >= CACHE_LIMIT) {
    cache.delete(cache.keys().next().value);
  }
  cache.set(key, { value, expires: Date.now() + (value ? CACHE_TTL_MS : MISS_TTL_MS) });
}

async function lookup(client, rawQuery) {
  const lastfm = new LastFM(client);
  if (!lastfm.apiKey) return null;

  const indianHint = hasIndianHint(rawQuery);
  const candidates = await lastfm.searchTracks(rawQuery, 5);

  const matched = candidates
    .map((candidate) => ({
      ...candidate,
      score: matchScore(rawQuery, candidate.author, candidate.title)
    }))
    .filter((candidate) => candidate.score >= MIN_QUERY_MATCH)
    .sort((a, b) => b.score - a.score || b.listeners - a.listeners);

  const best = matched.length
    ? matched.filter((candidate) => candidate.score === matched[0].score)
        .sort((a, b) => b.listeners - a.listeners)[0]
    : null;

  if (!best) {
    return indianHint
      ? { matched: false, title: null, artist: null, region: "Indian", searchQuery: null, rawQuery }
      : null;
  }

  const [trackTags, artistTags] = await Promise.all([
    lastfm.getTrackTags(best.author, best.title),
    lastfm.getArtistTags(best.author)
  ]);

  const merged = new Map();
  for (const tag of [...trackTags, ...artistTags]) {
    merged.set(tag.name, (merged.get(tag.name) || 0) + tag.count);
  }

  const region = indianHint
    ? "Indian"
    : classifyTags([...merged].map(([name, count]) => ({ name, count }))) || "Foreign";

  return {
    matched: true,
    title: best.title,
    artist: best.author,
    region,
    searchQuery: `${best.title} ${best.author}`,
    rawQuery
  };
}

async function resolveSong(client, rawQuery) {
  const key = normalize(rawQuery);
  if (key.length < 2 && !INDIAN_SCRIPT.test(String(rawQuery || ""))) return null;

  const cacheKey = key || String(rawQuery);
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.value;

  const value = await withTimeout(lookup(client, rawQuery), RESOLVE_TIMEOUT_MS);
  if (value === TIMED_OUT) return null;

  remember(cacheKey, value);
  return value;
}

function rankTracks(tracks, resolved) {
  if (!resolved || !resolved.matched || !Array.isArray(tracks)) return tracks;

  const wantedTitle = normalize(resolved.title);
  const wantedArtist = normalize(resolved.artist);
  const queryText = String(resolved.rawQuery || "").toLowerCase();

  const score = (track) => {
    const title = normalize(track.title);
    const author = normalize(String(track.author || "").replace(/\s*-\s*topic\s*$/i, ""));
    let total = 0;

    if (title && wantedTitle) {
      if (title === wantedTitle) total += 4;
      else if (title.includes(wantedTitle) || wantedTitle.includes(title)) total += 2;
    }

    if (author && wantedArtist && (author.includes(wantedArtist) || wantedArtist.includes(author))) {
      total += 3;
    }

    const rawTitle = String(track.title || "").toLowerCase();
    if (NOISE_WORDS.some((word) => rawTitle.includes(word) && !queryText.includes(word))) {
      total -= 3;
    }

    return total;
  };

  return tracks
    .map((track, index) => ({ track, index, score: score(track) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.track);
}

module.exports = { resolveSong, rankTracks, classifyTags, hasIndianHint };
