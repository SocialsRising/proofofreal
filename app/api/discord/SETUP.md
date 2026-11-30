# EARLY Discord bot: setup

Already done: the app exists and the bot is in the server.

1. **Bot token.** Discord Developer Portal → your app → **Bot** → **Reset Token** → copy it (it's a password: don't share it).
2. **Vercel** → proofofreal → **Settings → Environment Variables** → add these four (Production), then **Deployments → ⋯ → Redeploy**:
   - `DISCORD_APP_ID` = `1576975893417431060`
   - `DISCORD_PUBLIC_KEY` = `3315394c26c60d60ff6cdce8f0a98c4294fc2801d84f294e10b01e127fd468fa`
   - `DISCORD_BOT_TOKEN` = the token from step 1
   - `CRON_SECRET` = the value in `.env.discord.local` in the project folder (a random secret made for you; never committed)
3. **Streaks (optional, 1 minute).** Vercel → proofofreal → **Storage → Create Database → Upstash for Redis** (free) → connect to proofofreal → Redeploy.
4. **Discord Developer Portal** → **General Information** → **Interactions Endpoint URL** =
   `https://proofofreal.app/api/discord/interactions` → **Save Changes**.
5. Reminders post in **#elysium-private-alpha** (holders channel): in that channel's settings → Permissions → add the bot → allow **View Channel**, **Send Messages** and **Read Message History** (the 8-hour /gem and /boost limits read recent posts).
6. Tell Claude "done": it runs the one-time setup (registers the commands, creates the 3 region roles).

Reminders then post in #elysium-private-alpha on their own at 00:00 / 08:00 / 16:00 UTC (Vercel Cron), tagging only people who chose that region with `/region`.
