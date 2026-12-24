@AGENTS.md

# Production database access (Neon) — CHECK THIS BEFORE EVER SAYING "NOT CONNECTED"

This app's production database IS already reachable from Claude Code
through the Neon MCP connector tied to this account. It was already
connected the whole time — the mistake in the past was checking only the
obvious-looking database and stopping there. **Never tell the user to
reconnect a Neon/database connector, and never ask for DATABASE_URL or any
credential, before checking the exact project + database below.** If that
fails, THEN it's worth asking the user to check their setup — not before.

- Neon project_id: `cold-union-52053082`
- database_name: `celinaz_worship`
- branch: `main` (the only/default branch — omit branch_id)

The Neon project is named `celinaz-attendance-db`, which is misleading:
that name only describes its *default* database (`neondb`, a different
app entirely). This app's real data lives in a **second database inside
that same project**, named `celinaz_worship`. A Neon project can hold
several databases — always use `list_postgres_databases` on every project
a connector can see and check every database's name, never assume the
default/first one is the only one before concluding a project is
unrelated.

Use `mcp__Neon__run_sql` / `run_sql_transaction` directly against this
project_id + database_name for one-time fixes, corrections, or small
imports — there's no need to build a temporary in-app admin tool just to
run SQL. Still, always:
- Check existing rows first; never overwrite or delete without the user
  explicitly asking for that exact row.
- Get the user's explicit go-ahead before any write.

Reach for an in-app admin tool (a temporary route under `src/app/(app)/`
using the app's own `@/db` + server actions, verified locally first, then
removed once confirmed) only when the write genuinely needs the app's own
business logic — e.g. `upsertSong`'s title-deduping — not as the default
path for a plain insert/update.

