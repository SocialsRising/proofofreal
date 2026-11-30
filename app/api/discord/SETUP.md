# EARLY Discord bot: setup (about 10 minutes, once)

The bot runs on this site (no extra server). Commands: `/checkin` (streaks), `/region` (opt-in daily reminders),
`/montra`, `/help`, `/missions` (EARLY holders with a Vulcan role: Hatchling, Scout, Builder, Commander or Olympian).
It only reads Vulcan's roles; it creates and manages just three of its own: "Asia check-ins", "Europe check-ins", "USA check-ins".

1. **Create the app** at https://discord.com/developers/applications → New Application ("EARLY").
   - General Information: copy **Application ID** and **Public Key**.
   - Bot: Reset Token → copy the **bot token** (keep it secret).
2. **Invite it** (OAuth2 → URL Generator): scopes `bot` + `applications.commands`; permissions
   `Send Messages`, `Manage Roles`, `View Channels`. Open the URL and add it to the EARLY server.
   In Server Settings → Roles, drag the bot's role **above** the three "… check-ins" roles (Discord requires this to assign them).
3. **Server ID**: Discord Settings → Advanced → Developer Mode on, then right-click the server → Copy Server ID.
4. **Vercel → proofofreal → Settings → Environment Variables** (Production), then redeploy:
   - `DISCORD_APP_ID`, `DISCORD_PUBLIC_KEY`, `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`
   - `CRON_SECRET`: any long random string
5. **Streaks**: Vercel → Storage → Create → **Upstash for Redis** (free) → connect to proofofreal. It adds the KV env vars itself.
6. **Interactions URL**: back in the Discord app's General Information, set **Interactions Endpoint URL** to
   `https://proofofreal.app/api/discord/interactions` and Save (Discord checks it right away).
7. **GitHub → Settings → Secrets and variables → Actions**: add `CRON_SECRET` (same value as in Vercel).
   Then Actions → "Discord daily reminders" → Run workflow → `setup`. That registers the commands and creates the region roles.
8. Create a **#montra-daily** text channel (reminders post there). Optional: a holders-only channel for `/missions`.

Reminders post at 00:00 (Asia), 08:00 (Europe) and 16:00 UTC (USA), mentioning only people who picked that region.
