# NxtStep – Development Plan

Based on `NxtStep – High-Level Design (HLD).pdf` (2026-11-28) and `NxtStep Front-end Design-selection.pdf`.
Deadline: final presentation around **2027-01-29**.

## How we work

- Work is split into **phases** (from HLD §12), and each phase into **steps**. One step = one reviewable unit (roughly one PR).
- For each step, Claude writes the code, tests and a short "how to verify" note. You review, run it, and say **OK** or ask for changes.
- After each step, Claude also writes a plain-language **explanation**: what was built, why it was built that way, how the parts connect, and what each new term means. The team is new to this stack, so nothing should be a black box.
- The next step starts only after you approve the current one. The next phase starts only after its **gate** passes.
- If we fall behind, we cut scope inside the phase. The presentation date does not move.

---

## Phase 0 · Setup (Nov 30 – Dec 6)

| Step | What gets built | How you verify |
|---|---|---|
| 0.1 Repo skeleton | `git init`, folder layout from HLD §11 (`frontend/ backend/ data/ docs/`), `.gitignore`, `.editorconfig`, `.gitattributes`, README with setup steps, move the two PDFs into `docs/` | Folder tree matches the HLD; README steps make sense |
| 0.2 Backend skeleton | Flask app factory, config from env vars (`.env.example`), flask-smorest (OpenAPI at `/api/docs`), `/api/v1/health`, standard error shape `{error:{code,message}}`, pagination helper, pytest setup | `pytest` passes; `/api/v1/health` returns OK; Swagger page opens |
| 0.3 Database schema | SQLAlchemy 2 models for all ~20 tables (HLD §6 + the additions listed under "Gaps" below), first Alembic migration, `pg_trgm` extension | `flask db upgrade` builds an empty DB; you review the schema (this is the gate item) |
| 0.4 Seed + CSV templates | Seed command: 5 sample schools with majors, admissions, events, scholarships, JLPT sample items; `flask create-admin` CLI; demo student + demo admin; CSV templates in `data/` | `flask seed` fills the DB; API returns the sample data |
| 0.5 Frontend skeleton | Vite + React + TS, Tailwind with design tokens from the UI file (colors, font, radius), React Router, TanStack Query, react-i18next (`en.json`/`ja.json`), typed API client, shared **Header** (with EN/日本語 switch) and **Footer**, empty routed pages | `npm run dev` shows header/footer matching the design; language switch works |
| 0.6 Local dev + CI | Setup script + README steps (Node, pnpm, Python, Neon link in `.env`; see D1), GitHub Actions: backend lint (ruff) + pytest, frontend lint + typecheck + Vitest | Every member can run the app locally by following the README; CI is green |

**Gate 0:** schema reviewed, every member runs the app locally.

## Phase 1 · Core (Dec 7 – Dec 27)

| Step | What gets built | How you verify |
|---|---|---|
| 1.1 Auth API (M1) | register, login, logout, refresh (JWT access 15 min + refresh cookie 7 days, revocable), email verification, password reset, `GET/PATCH /me`, role decorators, Flask-Limiter on login, argon2 hashing. Emails go to the console in dev | pytest for all auth flows; try it in Swagger |
| 1.2 Auth UI | Sign in / Sign up page (design p.14), verify-email and reset-password pages, auth context, protected routes, "Continue as guest" | Sign up → verify link in console → sign in → header shows avatar/My page |
| 1.3 Catalog API (M2) | `GET /schools` with every filter (type, prefecture, field, tuition max, exam type, EJU, JLPT, text search with pg_trgm) + sort + paging; `/schools/{id}`, `/schools/{id}/majors`, `/majors/{id}` with admissions; scholarships list/detail with provider and eligibility filters. Published data only | pytest per filter; response under 500 ms on seed data |
| 1.4 School search UI | "Find your school" page (design p.6): filter sidebar, result cards, sort, URL-synced filters, empty/loading states, mobile filter drawer | Filters change the results and the URL; works at 360 px width |
| 1.5 School + major detail UI | Detail page (design p.7–8): header, campuses, major chips, major detail panel, admissions table, next open campus card, scholarships here, "About this data" box. Comments section stays a placeholder until Phase 3 | Click a school → major → see real seed data; "Last checked" + official link shown |
| 1.6 Scholarships UI | Scholarships page (design p.10) + a scholarship detail page (not in the design yet; same style) | Provider tabs and eligibility filters work |
| 1.7 i18n pass | All UI text in `en.json`/`ja.json`; DB fields use `_en`/`_ja` with the "JA only" fallback label; language order: user choice → browser → English; saved to `users.preferred_lang` | Switch to 日本語: every screen built so far is in Japanese |
| 1.8a Admin API (M9) | Admin-only endpoints to create/edit schools, campuses, majors, admissions, events, scholarships. New records start as drafts; drafts are edited directly; edits to published records become one `change_proposal` per field (a newer edit replaces an unreviewed one). `audit_log` for every action. Pending-changes list + counts for the sidebar | pytest: student gets 403; editing a published school creates proposals and leaves the live row unchanged |
| 1.8b Admin screens (M9) | Admin shell (dark sidebar, design p.15), schools / scholarships lists, Edit school page with live search-card preview, campus chips, majors and events lists, major / admission / event / scholarship forms | Admin edits a published school → it appears in pending changes; the public page is unchanged |
| 1.9 Admin: review queue + publish | Review changes page: field-level diff (old vs new), edit, approve/reject, publish/unpublish, `last_verified_at` update | Approve → change visible on the public page |
| 1.10 Admin: CSV import (M8) | Upload (5 MB limit, type check), row-by-row validation with an error report, creates proposals, `import_jobs` status | Import a template CSV with one bad row → clear error, good rows become proposals |
| 1.11 Landing page | Landing (design p.3–4) with hero search linked to the search page, feature cards, how-it-works, Japanese teaser, calendar teaser, CTA | Matches the design; hero search opens filtered results |
| 1.12 Data load | Load the team's real 25 schools and 10 scholarships via CSV | Gate check below |

**Gate 1:** a student finds a major; an admin imports and publishes a CSV.

## Phase 2 · Plan and track (Dec 28 – Jan 10)

| Step | What gets built | How you verify |
|---|---|---|
| 2.1 Favorites (M4) | Favorites API (unique per user/target), heart buttons on all cards, My page shell (design p.13) with Favorites tabs | Favorite from search → appears on My page |
| 2.2 Compare (M3) | Compare tray on search page (max 3, 4th blocked with a message), Compare page (design p.9) for majors and schools, "highlight differences", "No data" cells | Pick 3 → table; a 4th is refused |
| 2.3 Open campus calendar (M5) | Events API (`from/to/mine`), calendar page (design p.11) with month + list views (FullCalendar), open campus + application deadlines, day detail panel, Google Calendar link, `.ics` per event, personal `.ics` feed URL with a revocable token | Download .ics opens in Outlook/Apple; Google link pre-fills the event |
| 2.4 Email + reminder jobs | Email service (Brevo recommended, or Resend; console in dev), `/internal/jobs/daily-reminders` protected by a secret header, 7-day and 1-day reminders, `notifications_log` dedupe, data-change emails after an approved change, unsubscribe link, Reminders + Account settings on My page (incl. account delete) | Run the job by hand → one summary email; running it again sends nothing |
| 2.5 Deploy | Vercel (frontend), Render (API), Neon (Postgres, separate dev/prod), GitHub Actions schedule for jobs, prod seed of demo accounts. Vercel forwards `/api/*` to Render (rewrite), so sign-in cookies stay on one site (needed by the CSRF check from step 1.1); `COOKIE_SECURE=true` | Public URL works; scheduled job runs |
| 2.6 First user test | Checklist + feedback form for 3–5 students; fix the top issues | Notes from the test |

**Gate 2:** a reminder email arrives for a favorited open campus.

## Phase 3 · Learn and talk (Jan 11 – Jan 20)

| Step | What gets built | How you verify |
|---|---|---|
| 3.1 Japanese content (M6) | Import starter N3–N1 vocab/kanji/grammar/reading from an open dataset (license checked, attribution on an About page); `GET /jp/items`. *Done: words (tanos.co.uk, CC BY) and kanji (KANJIDIC, CC BY-SA) are open data; grammar and reading texts are written by the team, because no openly licensed grammar list was available. See `backend/data/japanese/SOURCES.md`.* | Items appear per level and category |
| 3.2 Japanese UI | Japanese page (design p.12): level switch, category tabs, list + flashcards, star to save (sign-in required), saved words on My page | Guest can study; student saves a word and sees it on My page |
| 3.3 Hot topics | 05:00 JST job: fetch Yahoo!ニュース topic headlines (7 fields) → free Google Gemini (optional, `AI_PROVIDER=gemini`) picks up to 3 topics, writes summary, extracts vocab (fixed prompt + JSON output) → saved as draft; admin Hot topics page to edit/publish; auto-publish fallback at 07:00; without AI admins write topics by hand; saving vocab copies it to `saved_vocab` | Run the job by hand → 3 drafts → publish → shown on the Japanese page |
| 3.4 Comments + reports (M7) | Comment API + UI on school/major pages (1,000 chars, 10/hour, shows right away, needs a confirmed email), report button (20/day), admin Reports queue (hide/delete/dismiss), admin user management (deactivate, promote to admin) | Post → report → admin hides → comment gone |
| 3.5 Admin dashboard | Stats (users, favorites, stale records 90+ days, job errors), import job list | Numbers match the DB |

**Gate 3:** feature freeze. Only bug fixes after this.

## Final · Polish and demo (Jan 21 – Jan 29)

- Bug fixes; pytest coverage for auth, favorites, compare and admin approve (HLD §10)
- Security pass: CSRF on cookie endpoints, rate limits, admin route checks, CSV validation, secrets only in env
- Accessibility (labels, keyboard, AA contrast) and mobile check at 360 px
- Privacy policy page (EN/JA), daily DB backup
- All 25 schools checked; demo script; 2 rehearsals
- **Stretch (only if Phase 3 finished early):** AI school match, then essay feedback (HLD §3.1)

---

## Gaps between the UI design and the HLD

The design shows a few things the HLD data model does not cover. My proposed handling (I'll apply these in step 0.3 unless you say otherwise):

1. **Campuses**: the detail page and admin show campuses, and majors have a campus. → Add a `campuses` table (`school_id`, `name_ja/_en`, address) and `majors.campus_id`.
2. **Card tags** (English program, No EJU required, Dormitory) → Add boolean columns on `schools`: `has_english_program`, `has_dormitory`. "No EJU" is computed from admissions.
3. **Campus photo and school emblem upload** → Store image URLs on `schools`. Phase 1: admin pastes a URL or uploads to storage (Supabase Storage). Uploads can wait until Phase 2.
4. **Scholarship provider type and eligibility filters** (Government/JASSO, private foundation, local government, school; language-school OK, apply before entry, can combine) → Add `provider_type` and boolean eligibility columns, plus `tags`.
5. **"Found wrong data? Tell us"** → Simple `data_reports` table that shows up in the admin Reports queue.
6. **Admin edits go through review** (design p.15 says so) → Admin can approve their own changes (small team), but every approval is logged in `audit_log`.
7. **Screens not in the design**: admin dashboard, review changes, CSV import, hot topics, reports, users; sign-in tab, verify/reset password, scholarship detail, saved words, reminders, account, privacy page, calendar list view, mobile layouts. → I'll build these in the same visual style; review them as they come.
8. **Design tokens** (taken from the mockups, to confirm): primary indigo `#4338CA`, navy `#1F1B4D`, coral accent `#FF7A59`, page background `#F6F6FB`, font Plus Jakarta Sans for Latin text; Japanese uses the fonts already on the device (Hiragino, Yu Gothic, Meiryo, Noto), so nothing extra downloads (decided in step 0.5). Tokens live in `frontend/src/index.css`.

## Decisions (2026-11-29)

- **D1 · Local setup (changed 2026-11-29)**: no Docker. Frontend runs with Node + pnpm, backend with Python + pip in a virtual environment, and the database is a free Neon PostgreSQL database (one per member) linked through `.env`. An optional `docker-compose.yml` for an offline database may come later; nobody has to use it.
- **D2 · Python version**: Python 3.12 or newer on each PC (this PC has 3.14 via `py`). The server is pinned to Python 3.12 (`PYTHON_VERSION` in `render.yaml`, step 2.5), the same as CI.
- **Package managers**: pnpm for the frontend (the team already knows it), pip for the backend.
- **D3 · API library**: flask-smorest (marshmallow schemas + OpenAPI docs).
- **D4 · Repo root**: `D:\NxtStep` is the repo root; the PDFs move into `docs/`.
- **D5 · PostgreSQL or MySQL** (open; decide before step 0.3): the team has only learned MySQL. PostgreSQL runs inside Docker, so nobody installs it, and code goes through SQLAlchemy, so very little raw SQL is written. Switching to MySQL is cheap before the schema exists and expensive after.

## School data: who does what

Claude does not find and enter the schools by itself. The HLD (§8) requires school data that admins have checked, and fees and dates found on the web are often out of date.

1. **Claude (changed 2026-11-30, team's request):** propose the ~25 schools (about 15 universities, 6 専門学校, 4 短期大学 in Tokyo, Osaka and Fukuoka). The list must include the team's own schools, **東京工科大学** and **日本工学院専門学校**. Claude also proposes 10–20 scholarships. The team confirms the list.
2. **Claude:** write the CSV templates (done in step 0.4). For development, Claude uses fictional sample data, so the school list doesn't hold up coding.
3. **Claude (optional):** draft rows for each school from its official pages, with a source URL on every row and unsure values left blank.
4. **Team:** check each row against the school's 募集要項 and official site, and fix it.
5. **Team admin:** import the CSV through the admin page and approve it (step 1.12).

**Status (2026-12-02):** steps 1 and 3 are done. The draft is in `data/real/`: 25 schools, 10 campuses, 44 majors and 10 scholarships, with blank tuition, admissions and open campus dates. All 89 rows import with no errors (test `test_the_real_school_data_imports_cleanly`). Steps 4 and 5 are the team's, using `data/real/CHECKLIST.md`.
