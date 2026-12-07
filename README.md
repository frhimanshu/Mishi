<h1 align="center">Mishi</h1>

<p align="center">
A Discord music bot built on Lavalink. Play from YouTube, Spotify, Apple Music, Deezer, JioSaavn, Gaana and SoundCloud with a clean Components V2 interface.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/node-%3E%3D20.18-0d0d0d?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/discord.js-14-0d0d0d?style=flat-square&logo=discord&logoColor=white" alt="discord.js">
  <img src="https://img.shields.io/badge/lavalink-v4-0d0d0d?style=flat-square" alt="Lavalink v4">
  <img src="https://img.shields.io/badge/license-MIT-0d0d0d?style=flat-square" alt="MIT License">
</p>

---

## Features

- Plays songs and playlists from YouTube, YouTube Music, Spotify, Apple Music, Deezer, JioSaavn, Gaana and SoundCloud
- Search, queue, history, previous, skip to, seek, rewind, forward, replay, shuffle, loop and autoplay
- Audio filters with a built-in stabilizer, playback speed and a sleep timer
- Lyrics, similar tracks and a discover command for finding new music
- Favourites: like songs, like the whole queue and play your liked songs later
- Persistent music request panel that members can use from a single channel
- 24/7 mode, custom prefix, no-prefix toggle, ignored channels and a per-user music source
- Play audio or video files straight from your device
- Per-server branding, user profiles and bios
- Sharded with `discord-hybrid-sharding` and supports multiple Lavalink nodes with automatic switching
- Data is stored locally in SQLite, so there is no external database to set up

## Commands

The default prefix is `.` and it can be changed per server with `setprefix`. Run `help` in Discord to see everything.

| Category | Commands |
| --- | --- |
| Music | `play` `search` `queue` `nowplaying` `pause` `resume` `skip` `forceskip` `skipto` `previous` `stop` `seek` `forward` `rewind` `replay` `shuffle` `loop` `autoplay` `volume` `speed` `filter` `remove` `clearqueue` `move` `join` `leave` `history` `lyrics` `similar` `discover` `grab` `playfile` `sleep` `forcefix` |
| Favourite | `like` `likeall` `unlike` `showliked` `playliked` |
| Config | `setprefix` `247` `source` `panel` `ignore` `noptoggle` `branding` `customname` |
| Information | `help` `ping` `stats` `uptime` `node` `users` `profile` `bio` `invite` `support` |
| Owner | `active` `backup` `badge` `blacklist` `eval` `getinv` `leaveserver` `mutual` `nopaccess` `nreconnect` `reload` `restart` `serverlist` `switchnode` `team` |

Owner commands only work for the user IDs listed in `ownerID`.

## Requirements

- Node.js 20.18.1 or newer
- A Discord bot application and token
- A Lavalink v4 server. The sources you can play depend on the plugins installed on it, for example LavaSrc for Spotify, Apple Music and Deezer and youtube-source for YouTube
- A Spotify application (client ID and secret) if you want Spotify links and searches
- A Last.fm API key, optional, used by the similar and discover features

## Setup

**1. Clone the repository and install the dependencies**

```bash
git clone https://github.com/frhimanshu/Mishi.git
cd Mishi
npm install
```

**2. Create your Discord bot**

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and create a new application.
2. Go to the Bot tab, reset the token and copy it.
3. On the same page, turn on the Server Members, Presence and Message Content intents.
4. Open OAuth2 and generate an invite link with the `bot` and `applications.commands` scopes. Give it at least View Channels, Send Messages, Embed Links, Attach Files, Read Message History, Add Reactions, Use External Emojis, Connect and Speak.

**3. Create your config file**

```bash
cp src/config.example.json src/config.json
```

Open `src/config.json` and fill in your values. `src/config.json` is listed in `.gitignore`, so your token never gets committed.

**4. Point the bot at a Lavalink node**

Add your Lavalink server to the `nodes` list in `src/config.json`. You can list more than one node.

**5. Start the bot**

```bash
npm start
```

To keep it running in the background on a server, use a process manager such as [PM2](https://pm2.keymetrics.io/):

```bash
pm2 start Shard.js --name mishi --node-args="--no-warnings"
```

## Configuration

Everything lives in `src/config.json`.

| Key | What it does |
| --- | --- |
| `token` | Your Discord bot token |
| `prefix` | Default command prefix |
| `ownerID` | Discord user IDs allowed to use the owner commands |
| `SpotifyID`, `SpotifySecret` | Spotify application credentials |
| `LastFmKey` | Last.fm API key |
| `color` | Accent color used in embeds |
| `node_source` | Default search source, for example `spsearch`, `ytsearch` or `ytmsearch` |
| `links` | Support server and invite links shown in buttons |
| `Webhooks` | Webhook URLs for activity logs |
| `nodes` | List of Lavalink nodes with `name`, `url`, `auth` and `secure` |

The webhooks `guild_join`, `guild_leave` and `player_delete` should be filled in, otherwise those log events throw an error in the console. You can paste the same webhook URL into all of them. `player_create`, `cmdrun`, `branding` and `ratelimit` are optional.

## Project structure

```
Mishi/
  Shard.js              starts the cluster manager
  index.js              the bot process run by each shard
  src/
    commands/           Music, Favourite, Config, Information and Owner commands
    events/             Client, Node and Player event handlers
    loaders/            load commands, events, nodes and players
    structures/         MusicClient and the SQLite database
    utils/              resolver, stabilizer, panels, rate limiter and other helpers
    custom/             embed, button and number formatting helpers
    config.js           reads src/config.json
    config.example.json copy this to src/config.json
```

## Security

Never commit `src/config.json`. It holds your bot token, API secrets and webhook URLs. If a token or secret is ever exposed, reset it right away in the Discord Developer Portal or the Spotify dashboard.

## Support

Questions or problems? Join the [support server](https://discord.gg/h9pDZRrrub).

## License

Released under the [MIT License](LICENSE).

<p align="center"><sub>Made by Himanshu</sub></p>
