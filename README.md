<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0d0d0d,100:FCE0E5&height=230&section=header&text=MISHI&fontSize=78&fontColor=FFFFFF&fontAlignY=40&desc=A%20music%20bot%20for%20Discord&descSize=18&descAlignY=62&animation=fadeIn" alt="Mishi, a music bot for Discord" width="100%">
</p>

<p align="center">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=500&size=16&duration=3200&pause=1300&color=FCE0E5&center=true&vCenter=true&repeat=true&width=520&height=30&lines=Play+from+every+major+platform.;Clean+Components+V2+interface.;Filters%2C+favourites%2C+lyrics+and+24%2F7+mode.;Built+on+Lavalink.+Made+for+communities." alt="Play from every major platform. Clean Components V2 interface.">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/NODE-20.18%2B-FCE0E5?style=for-the-badge&labelColor=0d0d0d&logo=nodedotjs&logoColor=white" alt="Node.js 20.18+">
  <img src="https://img.shields.io/badge/DISCORD.JS-V14-FCE0E5?style=for-the-badge&labelColor=0d0d0d&color=FCE0E5&logo=discord&logoColor=white" alt="discord.js v14">
  <img src="https://img.shields.io/badge/LAVALINK-V4-FCE0E5?style=for-the-badge&labelColor=0d0d0d&color=FCE0E5" alt="Lavalink v4">
  <img src="https://img.shields.io/badge/DATABASE-SQLITE-FCE0E5?style=for-the-badge&labelColor=0d0d0d&color=FCE0E5&logo=sqlite&logoColor=white" alt="SQLite">
  <img src="https://img.shields.io/badge/LICENSE-MIT-FCE0E5?style=for-the-badge&labelColor=0d0d0d&color=FCE0E5" alt="MIT License">
</p>

<p align="center">
  <b>A Discord music bot that plays from every major platform.</b><br>
  Queue songs, shape the sound with filters, save your favourites and keep the music going 24/7, all from a clean interface.
</p>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=rect&color=0:0d1117,50:FCE0E5,100:0d1117&height=2" alt="" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/FEATURES-FCE0E5?style=for-the-badge" alt="Features">
</p>

<table align="center">
  <tr>
    <td width="33%" valign="top"><b>Every source you use</b><br><sub>YouTube, Spotify, Apple Music, Deezer, JioSaavn, Gaana and SoundCloud.</sub></td>
    <td width="33%" valign="top"><b>Audio controls</b><br><sub>Filters, a stabilizer, speed control and a sleep timer.</sub></td>
    <td width="33%" valign="top"><b>Your favourites</b><br><sub>Like songs or whole queues and play them back whenever you want.</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><b>Request panel</b><br><sub>A persistent panel so members can request songs from one channel.</sub></td>
    <td width="33%" valign="top"><b>24/7 mode</b><br><sub>Keep Mishi in your voice channel around the clock.</sub></td>
    <td width="33%" valign="top"><b>Built to scale</b><br><sub>Sharded clusters and support for multiple Lavalink nodes.</sub></td>
  </tr>
</table>

<p align="center">
Also included: lyrics, similar track discovery, a play history, per-server branding, a no-prefix toggle, ignored channels and the option to play audio or video files straight from your device.
</p>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=rect&color=0:0d1117,50:FCE0E5,100:0d1117&height=2" alt="" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/HOW%20IT%20WORKS-FCE0E5?style=for-the-badge" alt="How it works">
</p>

```
Discord
   |
Shard manager
   |
Mishi clusters ----> SQLite
   |
Lavalink v4 nodes
   |
YouTube, Spotify, Apple Music,
Deezer, JioSaavn, Gaana, SoundCloud
```

Mishi runs as sharded clusters that talk to Discord. Audio is never processed by the bot itself: it asks your Lavalink nodes to find and stream the music, and keeps favourites, prefixes and settings in a local SQLite database.

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=rect&color=0:0d1117,50:FCE0E5,100:0d1117&height=2" alt="" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/COMMANDS-FCE0E5?style=for-the-badge" alt="Commands">
</p>

<p align="center">
The default prefix is <code>.</code> and it can be changed per server with <code>setprefix</code>. Run <code>help</code> in Discord to see everything.
</p>

<details open>
<summary><b>Music</b> &nbsp;<sub>34 commands</sub></summary>

| Command | Aliases | Description |
| --- | --- | --- |
| `autoplay` | `ap`, `auto` | Toggle autoplay mode |
| `clearqueue` | `cq`, `clearq` | Removes all songs in the music queue. |
| `discover` | `ar`, `radio` | Discover new music from artists similar to your favourite artist |
| `filter` | `eq`, `filters` | Sets the bot's sound filter. |
| `forcefix` | `fix` | Force fix music bot issues (not playing/not joining VC) |
| `forceskip` | `fs` | To force skip the current playing song. |
| `forward` | `ff`, `fastforward` | Fast forward the current song by specified seconds |
| `grab` | `save` | Grabs and sends you the song that is currently playing. |
| `history` | `played`, `recent` | Show the history of recently played songs |
| `join` | `j` | Join voice channel |
| `leave` | `dc`, `disconnect` | Leave voice channel |
| `loop` | - | Toggle music loop |
| `lyrics` | `ly`, `lyric` | Display lyrics for the currently playing song |
| `move` | `mv` | Move the bot to your current voice channel |
| `nowplaying` | `np` | Show the current playing song |
| `pause` | - | Pause the currently playing music |
| `play` | `p` | Plays a song or playlist. |
| `playfile` | - | Play an audio or video file from your device. |
| `previous` | `back`, `prev` | Play the previous song from history |
| `queue` | `q` | Show the server queue |
| `remove` | `rm` | Remove tracks from the queue |
| `replay` | `restart`, `rp` | Replay the current song from the beginning |
| `resume` | `r` | Resume currently playing music |
| `rewind` | `rw`, `backward` | Rewind the current song by specified seconds |
| `search` | `find` | Search for songs and artists and add them to queue |
| `seek` | - | Seek the currently playing song |
| `shuffle` | - | Shuffle queue |
| `similar` | `sim`, `related` | Get songs similar to currently playing track |
| `skip` | `s` | Skip the current song instantly. |
| `skipto` | `jump` | Skip to a specific song in the queue |
| `sleep` | `sleeptimer`, `timer` | Set a sleep timer to stop music after a duration |
| `speed` | `playback`, `tempo` | Change the playback speed of the current song |
| `stop` | - | Stops the music |
| `volume` | `v`, `vol` | Change volume of currently playing music |

</details>

<details>
<summary><b>Favourite</b> &nbsp;<sub>5 commands</sub></summary>

| Command | Aliases | Description |
| --- | --- | --- |
| `like` | `fav`, `favourite`, `favorite` | Add current song to your favorites |
| `likeall` | `lall`, `likequeue` | Add all songs from the current queue to your favorites |
| `playliked` | `Pfav`, `Playfav`, `Playfavorites , Pliked` | Play your favorite songs |
| `showliked` | `liked`, `favorites`, `favourites` | Show your favorite songs |
| `unlike` | `delfav`, `removefav`, `unliked`, `deleteliked` | Remove songs from your favorites |

</details>

<details>
<summary><b>Config</b> &nbsp;<sub>8 commands</sub></summary>

| Command | Aliases | Description |
| --- | --- | --- |
| `247` | `24/7`, `alwayson` | Enable or disable 24/7 mode to keep the bot in voice channel |
| `branding` | `setprofile`, `botprofile`, `customize` | Customize the bot's server profile (avatar, banner, bio, nickname). |
| `customname` | `cn`, `nt` | Customize the bot display name style. |
| `ignore` | `ig` | Manage the list of channels the bot ignores |
| `noptoggle` | `nptoggle`, `noprefix` | Enable or disable No Prefix. |
| `panel` | - | Set up a persistent music request panel in a channel |
| `setprefix` | `prefix` | Sets a custom prefix. |
| `source` | - | Set your preferred music source for searches |

</details>

<details>
<summary><b>Information</b> &nbsp;<sub>10 commands</sub></summary>

| Command | Aliases | Description |
| --- | --- | --- |
| `bio` | - | Manage your profile bio. |
| `help` | `h` | Shows all commands |
| `invite` | `inv` | Get the bot's invite link |
| `node` | `nodes` | Shows all Lavalink node stats and this guild's active player info |
| `ping` | `latency`, `pong` | Displays the bot's websocket latency. |
| `profile` | `pr` | Displays a user's profile card. |
| `stats` | `statistics`, `botinfo`, `bi` | Show bot statistics |
| `support` | `sup` | Get the support server invite link |
| `uptime` | `up` | Shows the bot's uptime |
| `users` | `botusers` | Shows the bot's total users and servers |

</details>

Owner commands (15) are restricted to the user IDs listed in `ownerID`: `active` `backup` `badge` `blacklist` `eval` `getinv` `leaveserver` `mutual` `nopaccess` `nreconnect` `reload` `restart` `serverlist` `switchnode` `team`

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=rect&color=0:0d1117,50:FCE0E5,100:0d1117&height=2" alt="" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/GETTING%20STARTED-FCE0E5?style=for-the-badge" alt="Getting started">
</p>

**Requirements:** Node.js 20.18.1 or newer, a Discord bot application, and a Lavalink v4 server. The sources you can play depend on the plugins installed on your Lavalink, for example LavaSrc for Spotify, Apple Music and Deezer and youtube-source for YouTube. A Spotify application is needed for Spotify links, and a Last.fm key is optional (used by similar and discover).

```bash
# 1. Clone the repo
git clone https://github.com/frhimanshu/Mishi.git
cd Mishi

# 2. Install dependencies
npm install

# 3. Create your config
cp src/config.example.json src/config.json
# then fill in src/config.json with your token, Spotify keys and Lavalink node

# 4. Run the bot
npm start
```

<details>
<summary><b>Creating the Discord bot application</b></summary>

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and create a new application.
2. Go to the Bot tab, reset the token and copy it into `src/config.json`.
3. On the same page, turn on the Server Members, Presence and Message Content intents.
4. Open OAuth2 and generate an invite link with the `bot` and `applications.commands` scopes. Give it at least View Channels, Send Messages, Embed Links, Attach Files, Read Message History, Add Reactions, Use External Emojis, Connect and Speak.

</details>

<details>
<summary><b>Keeping it running with PM2</b></summary>

```bash
npm install -g pm2
pm2 start Shard.js --name mishi --node-args="--no-warnings"
pm2 save
```

</details>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=rect&color=0:0d1117,50:FCE0E5,100:0d1117&height=2" alt="" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/CONFIGURATION-FCE0E5?style=for-the-badge" alt="Configuration">
</p>

Everything lives in `src/config.json`, which is ignored by Git so your secrets are never committed.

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

<details>
<summary><b>Project structure</b></summary>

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

</details>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=rect&color=0:0d1117,50:FCE0E5,100:0d1117&height=2" alt="" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TECH%20STACK-FCE0E5?style=for-the-badge" alt="Tech stack">
</p>

<p align="center">
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/Node.js-111111?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js"></a>
  <a href="https://discord.js.org"><img src="https://img.shields.io/badge/discord.js-111111?style=for-the-badge&logo=discord&logoColor=white" alt="discord.js"></a>
  <a href="https://lavalink.dev"><img src="https://img.shields.io/badge/Lavalink-111111?style=for-the-badge" alt="Lavalink"></a>
  <a href="https://github.com/shipgirlproject/Shoukaku"><img src="https://img.shields.io/badge/Shoukaku-111111?style=for-the-badge" alt="Shoukaku"></a>
  <a href="https://github.com/Takiyo0/Kazagumo"><img src="https://img.shields.io/badge/Kazagumo-111111?style=for-the-badge" alt="Kazagumo"></a>
  <a href="https://github.com/WiseLibs/better-sqlite3"><img src="https://img.shields.io/badge/SQLite-111111?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite"></a>
</p>

<p align="center">
Built with <a href="https://discord.js.org">discord.js</a>, <a href="https://github.com/shipgirlproject/Shoukaku">Shoukaku</a> and <a href="https://github.com/Takiyo0/Kazagumo">Kazagumo</a> on top of <a href="https://lavalink.dev">Lavalink</a>, with better-sqlite3 for local storage and discord-hybrid-sharding for clustering.
</p>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=rect&color=0:0d1117,50:FCE0E5,100:0d1117&height=2" alt="" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/SUPPORT-FCE0E5?style=for-the-badge" alt="Support">
</p>

<p align="center">
Questions, bugs or ideas? Join the support server.
</p>

<p align="center">
  <a href="https://discord.gg/h9pDZRrrub">
    <img src="https://img.shields.io/badge/SUPPORT%20SERVER-FCE0E5?style=for-the-badge&labelColor=0d0d0d&logo=discord&logoColor=white" alt="Join the support server">
  </a>
</p>

<p align="center">
Never commit <code>src/config.json</code>. If a token or secret is ever exposed, reset it right away in the Discord Developer Portal or the Spotify dashboard.<br>
Released under the <a href="LICENSE">MIT License</a>.
</p>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0d0d0d,100:FCE0E5&height=110&section=footer" alt="" width="100%">
</p>

<p align="center"><sub>Made by <a href="https://github.com/frhimanshu">Himanshu</a> &nbsp;|&nbsp; <a href="https://himanshu-xi.vercel.app/">Portfolio</a></sub></p>
