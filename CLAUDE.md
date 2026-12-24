@AGENTS.md

# One-time data imports (sermon schedules, etc.)

When asked to import a batch of data (e.g. a printed sermon schedule) into
the Service Log or anywhere else in this app, do it this way without being
asked — never suggest reconnecting a database connector or ask for a
DATABASE_URL/credentials:

1. Build a temporary admin-only route under `src/app/(app)/` with a server
   action that writes through the app's own existing `@/db` connection —
   this session has no other path to the production database, but the
   deployed app always does. The existing `(app)` auth gate covers it.
2. Make every insert conflict-safe: check the relevant unique key (e.g.
   `services.date`) first and skip rows that already exist. Never
   overwrite or delete existing data unless explicitly told to.
3. Verify locally first (swap `src/db/index.ts` to `drizzle-orm/node-postgres`
   against a local Postgres + `.env.local`, migrate, seed an admin user, run
   the tool, check the result, then revert the driver swap before
   committing) — including a run where some rows already exist, to prove
   the skip logic actually protects them.
4. Get explicit approval, then push and deploy as usual.
5. Add a plain link to the tool from Maintenance so it's easy to find, and
   tell the user exactly where to click — they do the real write themselves,
   logged into the actual production app.
6. Once they've confirmed it worked, remove the tool (files + the
   Maintenance link) in a follow-up commit.

