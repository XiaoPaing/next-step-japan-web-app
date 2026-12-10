# Backups: how to get the data back

Written 2026-12-11 from Neon's documentation for the **Free plan**
(https://neon.com/docs/manage/backups). Neon changes its plans now and then.

## The short version

| Problem | What to do |
|---|---|
| Something broke **in the last 6 hours** | Neon instant restore (below) |
| You're about to do something **risky** | Take a Neon snapshot first |
| Everything is lost or too old to restore | Start again from the CSV files (below) |

**Take a snapshot before:** a big CSV import, a database migration by hand, and
**the day before a presentation or grading**.

Why this is enough for us: all school, major and scholarship data is in git
(`data/real/*.csv`), and the demo accounts can be made again with one command. Only
real users' accounts, favorites and comments exist just in the database, and for this
project there are few of those. (The team decided on 2026-12-11 not to run a nightly
backup job.)

## Undo a mistake: Neon instant restore (last 6 hours)

1. Neon Console → your project → the production branch → **Backup & Restore**.
2. **Restore from history** → pick a time **before** the mistake → check the summary →
   **Restore**.
3. Neon first keeps the current state as a new branch named like `main_old_<time>`, so
   the restore itself can be undone. Delete that branch when you're sure.

The whole database goes back in time (all tables). The connection string stays the
same, and the site loses its connection for a moment.

## Before a risky step: a snapshot

Neon Console → **Backup & Restore** → **Create snapshot**. The free plan keeps **one**
snapshot, so a new one replaces the old one. To go back: open the snapshot →
**Restore**. Neon keeps the state before the restore as a branch, like above.

## Start again from the CSV files

If the database is lost completely:
1. Make an empty database (a new Neon project or branch) and put its connection string
   in Render's `DATABASE_URL` (and in `backend/.env` for your PC).
2. Deploy, or on your PC run in `backend`: `flask db upgrade` (creates the tables) and
   `flask demo-accounts` (creates the demo accounts).
3. Admin → CSV import, in this order: schools → campuses → majors → admissions → open
   campus events → scholarships, from `data/real/`. Then publish the schools.

What is lost this way: real users' accounts, favorites, comments and saved words, and
any admin edits that were not copied back into the CSV files.

## What the database does NOT contain

Settings on Render, Vercel, GitHub and Brevo (keys, passwords) are not in the database.
They are listed in `docs/DEPLOY.md`, and the secrets themselves are in the team's
password manager. School photos are links to the schools' sites, not files.
