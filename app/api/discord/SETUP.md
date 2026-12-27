# Growth Engine Discord bot

One job: daily habit check-ins in **#personal-growth**, with one monthly leaderboard.

- Members type `/checkinhabit` (or tap **Check in** on the daily post) and say what they did in one line. It posts for everyone, by name, with their streak. Nobody is ever tagged.
- One check-in a day. The day starts at 10:00 UTC, so evenings count for the right day everywhere. If today is done, the command shows the leaderboard instead.
- One missed day keeps the streak, two in a row reset it. The leaderboard starts over each month, and the post on the 1st names last month's top three.
- The daily post goes out at 14:00 UTC / 8 AM Central (Vercel Cron → `/api/discord/habits`).
- Links are blocked. Mods can remove a check-in by deleting the bot's message; the count stays.

## Setup

1. Vercel → proofofreal → Environment Variables: `DISCORD_APP_ID`, `DISCORD_PUBLIC_KEY`, `DISCORD_BOT_TOKEN`, `CRON_SECRET`, plus the Upstash store.
2. Discord Developer Portal → General Information → Interactions Endpoint URL = `https://proofofreal.app/api/discord/interactions`.
3. Give the bot **View Channel** and **Send Messages** in #personal-growth.
4. Tell Claude "done": it runs `/api/discord/setup`, which registers the command, names the bot and checks the channel.

The older EARLY bot (Elysium check-ins, region reminders, raids, gems, boosts) is in git at `204d608`.
