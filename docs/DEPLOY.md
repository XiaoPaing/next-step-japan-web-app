# Putting NxtStep online (step 2.5)

When you're done, the app runs on free services:

```
 Visitor's browser
       │  https://nxtstep.vercel.app            (example address)
       ▼
 ┌───────────┐  /api/*  ┌──────────────┐        ┌──────────────────┐
 │  Vercel   │ ───────▶ │    Render    │ ─────▶ │ Neon (production │
 │ (website) │          │ (Flask API)  │        │    database)     │
 └───────────┘          └──────────────┘        └──────────────────┘
                               ▲   │
           GitHub Actions ─────┘   └──▶ Brevo (sends the emails)
           (every day at 08:00 JST: "send today's reminders")
```

- **Vercel** serves the React website and forwards every `/api/...` request to Render.
  The browser only ever talks to Vercel, so the sign-in cookie stays on one site.
- **Render** runs the Flask API. On every start it updates the database tables
  (`flask db upgrade`) and makes sure the demo accounts exist (`flask demo-accounts`).
- **Neon**: a **new, separate** database for production. Never use your dev database.
- **Brevo** sends the emails (sign-up confirmation, password reset, reminders).
- **GitHub Actions** calls the reminder job every morning.

Do the parts in this order. One person (the team leader) does it, using a
team Google account if you have one. It takes about an hour.

> **Secrets rule:** passwords, database links and API keys go **only** into the
> Render / GitHub settings pages. Never into code, chat, or git.

---

## 1. Neon: the production database

1. Go to <https://console.neon.tech> → **New project**.
2. Name: `nxtstep-prod`. Postgres version: the default. Region: **AWS Asia Pacific (Singapore)**.
3. On the project page, click **Connect**. Turn **Connection pooling OFF**,
   then copy the link (starts with `postgresql://`). Keep the tab open: you paste it in part 3.

The tables are created automatically by Render in part 3. Nothing else to do here.

## 2. Brevo: sending emails

1. Sign up at <https://www.brevo.com> (free plan: 300 emails a day).
2. **Senders, domains & dedicated IPs → Senders → Add a sender**: use the team's
   email address (for example a Gmail address). Brevo emails a code; confirm it.
3. **SMTP & API → API keys → Generate a new API key**. Name it `nxtstep-render`
   and copy it (starts with `xkeysib-`). It is shown only once.

Without your own domain, some emails may land in the spam folder. That's OK for
the school project; tell testers to check spam.

*(You can skip Brevo at first: then emails are only printed in Render's **Logs**
tab, like the `flask run` terminal at home. Sign-up still works, but nobody can
confirm their email.)*

## 3. Render: the API

1. Sign up at <https://render.com> **with your GitHub account**.
2. **New → Blueprint** → choose the `next-step-japan-web-app` repository.
   Render finds `render.yaml` and shows one service, **nxtstep-api**.
3. It asks for the secret values:

   | Name | What to paste |
   |---|---|
   | `DATABASE_URL` | the Neon link from part 1 |
   | `FRONTEND_ORIGIN` | for now `https://nxtstep.vercel.app`; you fix it in part 5 |
   | `SEED_DEMO_PASSWORD` | a new password for both demo accounts (12+ characters, not `nxtstep-demo`). Write it in the team's password note. |
   | `MAIL_FROM` | `NxtStep <the-sender-address-from-part-2>` |
   | `BREVO_API_KEY` | the key from part 2 (or leave empty) |

4. Click **Apply**. The first build takes about 5 minutes. Wait until the
   service says **Live**.
5. Copy the service's address at the top, e.g. `https://nxtstep-api.onrender.com`.
   Open `<that address>/api/v1/health` in your browser. You should see
   `"database": "ok"`.
6. If you added a Brevo key: **Environment** tab → change `MAIL_BACKEND` from
   `console` to `brevo` → **Save, rebuild and deploy**.

> The free server **goes to sleep** after 15 minutes without visitors. The next
> visit then waits up to a minute while it wakes up. That's normal on the free plan.

**If your Render address is not exactly `nxtstep-api.onrender.com`** (Render adds
letters when the name is taken), tell Claude the address, or change it yourself in
`frontend/vercel.json` and push, **before** part 4.

## 4. Vercel: the website

1. Sign up at <https://vercel.com> **with your GitHub account**.
2. **Add New → Project** → import `next-step-japan-web-app`.
3. **Root Directory**: click Edit → choose `frontend`. Vercel detects **Vite**
   and pnpm by itself. Don't add any environment variables.
4. Click **Deploy**. After about 2 minutes you get an address, e.g.
   `https://next-step-japan-web-app.vercel.app`. You can change the name under
   **Settings → Domains** (e.g. `nxtstep.vercel.app`, if it's free).

## 5. Connect them

1. Render → nxtstep-api → **Environment** → set `FRONTEND_ORIGIN` to your exact
   Vercel address (`https://...vercel.app`, no `/` at the end) → **Save, rebuild and deploy**.
   Links in emails and the calendar feed use this address.

## 6. The daily reminder job

1. Render → nxtstep-api → **Environment** → find `JOB_SECRET` → click the eye icon → copy it.
2. GitHub → the repository → **Settings → Secrets and variables → Actions**:
   - **Secrets** tab → **New repository secret**: name `JOB_SECRET`, value: what you copied.
   - **Variables** tab → **New repository variable**: name `API_ORIGIN`,
     value: your Render address (e.g. `https://nxtstep-api.onrender.com`).
3. **Actions** tab → **Daily reminders** → **Run workflow**. After about a minute it
   should be green ✓, with a line like `{"users_emailed": 0, ...}` in its log.
   From now on it runs by itself every day at 08:00 Japan time.

## 7. Load the real schools

The production database starts with only the two demo accounts. Load the real data
the same way as in step 1.12:

1. Open your Vercel address → **Sign in** as `demo.admin@example.com` with the
   `SEED_DEMO_PASSWORD` from part 3.
2. **Admin → CSV import**: upload the files from `data/real/` **in this order**:
   schools → campuses → majors → scholarships. Check the preview, then **Import**.
3. New rows are **drafts**: publish the schools you have checked (see
   `data/real/CHECKLIST.md`). Only published schools are visible to students.

## 8. Check that it works ("gate" for step 2.5)

- [ ] The Vercel address opens the home page, on a phone too.
- [ ] Sign up with a real email → the confirmation email arrives (check spam) → the link works.
- [ ] Sign in, **refresh the page**: you are still signed in (the cookie works).
- [ ] Add a favorite → it shows on My page.
- [ ] Switch to 日本語 → the whole site is in Japanese.
- [ ] `/open-campus` → "Subscribe" link starts with your Vercel address.
- [ ] GitHub **Actions → Daily reminders** ran green.

## 9. Daily hot topics with free AI (step 3.3, optional)

Without AI, admins write each day's topics on **Admin → Hot topics**. That always works.
To let Google Gemini (free tier, no credit card) write the first drafts:

**Why GitHub calls Gemini, not Render:** Google refuses free Gemini calls from our
Render server's location ("User location is not supported"). GitHub's servers are
allowed. So on the live site:
1. Render reads the news feed and prepares the exact request (`/hot-topics/prepare`).
2. The GitHub workflow sends it to Gemini with the key.
3. GitHub gives Gemini's answer back to Render, which checks it and saves the drafts
   (`/hot-topics/answer`). The key is only on GitHub, never on Render.

Setup:
1. Go to https://aistudio.google.com, sign in with the team Google account, and
   choose **Get API key → Create API key**.
2. GitHub → repository → Settings → Secrets and variables → Actions → **New repository
   secret**: name `GEMINI_API_KEY`, value = the key. (`API_ORIGIN` and `JOB_SECRET`
   are already there from part 6.)
3. Render → nxtstep-api → Environment: `AI_PROVIDER` = `github` → Save. Delete
   `GEMINI_API_KEY` from Render if you added it there; Render doesn't need it.
4. Try it: Actions → Hot topics → Run workflow (keep `hot-topics`). After about a
   minute the drafts are on Admin → Hot topics. On that page admins also get a
   **Draft with AI on GitHub** button that opens the same Run workflow page.

Every day `.github/workflows/hot-topics.yml` runs by itself:
- 05:00 JST: Gemini picks up to 3 Yahoo!ニュース headlines from different fields and
  drafts an easy-Japanese title, a 2–3 sentence summary and 5–8 words for each.
- 07:00 JST: drafts no admin checked are published.

On your own PC (Japan is allowed) the server can call Gemini itself:
`backend/.env` → `AI_PROVIDER=gemini` and `GEMINI_API_KEY=...`, then use the
**Draft with AI** button or `flask hot-topics`.

Rules we keep:
- Only public news **headlines** go to Gemini, never user data. (On the free tier
  Google may use what we send to improve its products.) The data check (part 10)
  also sends public official school pages; the team agreed to that on 2026-12-10.
- The AI may only use a headline from our list; the link always comes from the feed,
  never from the AI. Render refuses answers with links to any other site.
- We use only headlines and links, never article text (not even Yahoo's short page
  summary). Every topic shows "Source: Yahoo!ニュース (summary written by NxtStep)"
  and links to the news; the About page says copyright belongs to Yahoo and the
  publishers.
- Source: Yahoo!ニュース topic feeds (domestic, world, business, entertainment,
  sports, it, science). Yahoo's RSS page says the feeds are for personal use only
  and not for public websites; the team chose to use them for this non-commercial
  educational project. If that becomes a problem, switch to MEXT, whose terms allow
  reuse (Government Standard Terms, CC BY 4.0 compatible): set `HOT_TOPIC_FEEDS` to
  `https://www.mext.go.jp/b_menu/news/index.rdf` (Render → Environment). NHK is not
  used: its robots.txt blocks AI tools.
- If the free limit runs out or Gemini is down, the run shows a red ✗ on GitHub with
  Google's reason, and nothing is saved. Admins can write the topics by hand as usual.

## 10. Daily data check: fees and dates from the official pages (step F.5)

`.github/workflows/data-check.yml` runs every day at 04:00 JST. It needs nothing new:
the same `API_ORIGIN`, `JOB_SECRET` and `GEMINI_API_KEY` as part 9.

What it does (`scripts/data_check.py`, server side `backend/app/data_check.py`):
1. Asks Render for up to 15 official pages that are due. These are the `source_url`
   of majors, admission routes and scholarships; each page is checked about once a week.
2. Downloads each page (HTML or PDF).
3. Render compares the page with last week's copy. **Unchanged**, and the AI had
   confirmed our values → "Last checked" moves to today, and the AI is not asked.
   **New or changed** → Gemini reads it and reports fees, years, quotas and dates,
   each with a short quote from the page.
4. Render keeps only values whose quote really is on the page (HTML) and that pass the
   admin form's checks. Different from ours → **Admin → Review changes**, labelled
   "Found automatically", with the quote and a link to the page.

Admins compare the number with the linked page and click Approve. Nothing goes live
without that click, and a value an admin rejected is not proposed again.

Tips:
- Point a major's `source_url` at the page that has its numbers, such as the fee page
  or a 募集要項 PDF. Gemini can read PDFs, so blanks we couldn't fill by hand get filled.
- Try it: Actions → Data check → Run workflow. The summary is on the admin dashboard
  ("Check official pages"). A page that refuses downloads is reported there; one or
  two such pages are normal.

## 11. Backups

Neon's free plan can undo the last 6 hours, and you can keep 1 snapshot. Take a
snapshot before risky steps and the day before a presentation. How to restore:
[docs/BACKUP.md](BACKUP.md).

## When something goes wrong

| Problem | Where to look / what to do |
|---|---|
| Render build or start failed | Render → nxtstep-api → **Logs**. A message like `SECRET_KEY must be ...` or `FRONTEND_ORIGIN must be ...` says which setting is missing or wrong. |
| `Set SEED_DEMO_PASSWORD before seeding a production database` | Add `SEED_DEMO_PASSWORD` in Render → Environment. |
| Website loads, but every page says it can't reach the server | `frontend/vercel.json` has the wrong Render address, or Render is still waking up (wait a minute). |
| Signed out after every refresh | `FRONTEND_ORIGIN` must be the exact Vercel address with `https://`; open the site through that address. |
| No emails arrive | `MAIL_BACKEND` must be `brevo`, and `MAIL_FROM` must be the sender you confirmed in Brevo. Render **Logs** shows the error. Check spam. |
| Daily reminders job is red | Open the run in the Actions tab: `404` = `JOB_SECRET` differs between GitHub and Render; `"errors": 1` = an email failed (see Render Logs). |
| Everyone gets "Too many requests" at once | The proxy setting is off: `PROXY_COUNT` on Render must be `2`. |

## Updating the live site

Push to `main` on GitHub. Vercel and Render notice and deploy the new version by
themselves (Render also updates the database tables). Nothing else to do.
