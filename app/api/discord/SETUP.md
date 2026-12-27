# EARLY Discord bot: setup

Already done: the app exists and the bot is in the server.

1. **Bot token.** Discord Developer Portal → your app → **Bot** → **Reset Token** → copy it (it's a password: don't share it).
2. **Vercel** → proofofreal → **Settings → Environment Variables** → add these four (Production), then **Deployments → ⋯ → Redeploy**:
   - `DISCORD_APP_ID` = `1576975893417431060`
   - `DISCORD_PUBLIC_KEY` = `3315394c26c60d60ff6cdce8f0a98c4294fc2801d84f294e10b01e127fd468fa`
   - `DISCORD_BOT_TOKEN` = the token from step 1
   - `CRON_SECRET` = the value in `.env.discord.local` in the project folder (a random secret made for you; never committed)
3. **Streaks + leaderboard (1 minute).** Vercel → proofofreal → **Storage → Create Database → Upstash for Redis** (free) → connect to proofofreal → Redeploy. Without it, `/checkin` still works once every 24h (read from channel history) but there are no streaks or `/leaderboard`.
4. **Discord Developer Portal** → **General Information** → **Interactions Endpoint URL** =
   `https://proofofreal.app/api/discord/interactions` → **Save Changes**.
5. Reminders post in **#elysium-private-alpha** (holders channel): in that channel's settings → Permissions → add the bot → allow **View Channel**, **Send Messages** and **Read Message History** (the 8-hour /gem and /boost limits read recent posts).
6. Tell Claude "done": it runs the one-time setup (registers the commands, creates the 3 region roles).

Reminders then post in #elysium-private-alpha on their own at 00:00 / 08:00 / 16:00 UTC (Vercel Cron), tagging only people who chose that region with `/region`.

## Raids

- Create a **#raids** channel (optional; without one, raids post in #elysium-private-alpha) and give the bot **View Channel**, **Send Messages** and **Read Message History** there.
- Members queue X posts with `/raid` (1 per member every 24h, max 15 per raid). Mods remove spam by deleting the queued message: the daily raid only lists posts still in the channel.
- Every day at 17:00 UTC (Vercel Cron → `/api/discord/raids`) the bot posts one list and pings the **Raiders** role once. Members join or leave with `/raids` or the button under each raid.
- Re-run the setup after deploying: it registers `/leaderboard`, `/raid`, `/raids` and creates the **Raiders** role.

## Habit check-ins

- Create a **#personal-growth** channel and give the bot **View Channel** and **Send Messages** there. The name can have emoji in it.
- Every day at 14:00 UTC / 8 AM Central (Vercel Cron → `/api/discord/habits`) the bot posts a check-in with two buttons and this month's top five. It pings nobody.
- Members tap **Check in** (or type `/habit`), say what they did in one line, and it posts for everyone with their streak. One a day; the day starts at 10:00 UTC, so evenings count for the right day everywhere.
- One missed day keeps the streak, two in a row reset it. The leaderboard (`/habitboard`) starts over each month, and the post on the 1st names last month's top three.
- Links are blocked. Mods can remove a check-in by deleting the bot's message; the count stays.
- Re-run the setup after deploying: it registers `/habit` and `/habitboard` and checks the channel.
