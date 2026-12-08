# NxtStep – Database design

PostgreSQL · 24 tables in 5 groups · defined in `backend/app/models/` · created by the Alembic migrations in `backend/migrations/versions/`.

This expands HLD §6. Changes from the HLD are marked **(added)** or **(changed)**, each with the reason.

## Rules for every table

- **id**: auto-numbered primary key (1, 2, 3, ...).
- **created_at / updated_at**: filled in automatically.
- **Public data** (schools, campuses' parent, majors, admissions, scholarships, events) also has:
  - `status`: `draft` (hidden from students) / `published` / `archived`
  - `source_url`: the official page the data came from
  - `last_verified_at`: when an admin last checked it ("Last checked: YYYY-MM-DD")
  - `updated_by`: the admin who last changed it
- Text shown to users has two columns: `name_ja` and `name_en`. If `_en` is empty, the UI shows Japanese with a "JA only" label.
- Money is whole **yen** (integers). JLPT levels are numbers **1–5** (N2 = 2).
- Allowed values (for example school type) are stored as text, and the database refuses anything else.

## How the main tables connect

```mermaid
erDiagram
    schools ||--o{ campuses : has
    schools ||--o{ majors : offers
    campuses |o--o{ majors : "taught at"
    majors ||--o{ admissions : "admission routes (per year)"
    schools ||--o{ open_campus_events : holds
    schools }o--o{ scholarships : "scholarship_schools"

    users ||--|| notification_settings : has
    users ||--o{ favorites : saves
    users ||--o{ compare_lists : compares
    users ||--o{ comments : writes
    comments ||--o{ reports : "reported in"
    users ||--o{ saved_vocab : keeps
    users ||--o{ saved_topics : keeps

    hot_topics ||--o{ hot_topic_vocab : contains
    import_jobs ||--o{ change_proposals : creates
```

`favorites`, `comments` and `data_reports` point at different kinds of things (a school, a major, ...). They store `target_type` + `target_id` instead of a foreign key.

## 1 · Users and accounts

| Table | Purpose | Key columns |
|---|---|---|
| `users` | Everyone with an account | email (unique), password_hash, display_name, role (`student`/`admin`), preferred_lang (`en`/`ja`), jlpt_level, email_verified, is_active, calendar_token |
| `notification_settings` | One row per user | email_enabled, remind_open_campus_days `[7,1]`, remind_deadline_days `[7,1]`, notify_data_change |
| `refresh_tokens` **(added)** | Sign-in sessions, so sign-out can cancel them (HLD F1) | jti, expires_at, revoked_at |

## 2 · School catalog

| Table | Purpose | Key columns |
|---|---|---|
| `schools` | All school types in one table | **slug** (unique code, e.g. `minato-intl`), type (`university`/`junior_college`/`vocational`/`college`), name_ja/en, ownership, prefecture, city_ja/en, website, intl_student_page, description_ja/en, has_english_program, has_dormitory, emblem_url, photo_url |
| `campuses` **(added)** | The UI shows campuses on the school page and per major | school_id, name_ja/en, prefecture, city, address_ja |
| `majors` | Detail page source | school_id, campus_id, **code** (unique within the school), faculty_ja/en, name_ja/en, field (`it`, `business`, ...), degree, capacity, intl_quota, tuition_yearly, entrance_fee |
| `admissions` **(changed)** | One admission route of a major for one year | major_id, year, name_ja/en, exam_types `["eju","documents","interview"]`, eju_required, eju_subjects (codes: `japanese`, `science`, `japan_and_world`, `math1`, `math2`; added in migration 3), jlpt_min_level, application_start/end, exam_date, result_date, details_json |
| `scholarships` | Scholarship list and detail | **slug**, name_ja/en, provider_ja/en, provider_type **(added)**, amount_type, amount, reduction_rate, period, language_school_ok / apply_before_entry / can_combine **(added)**, jlpt_min_level, tags_en / tags_ja (migration 3), eligibility_json, application_start/end, url |
| `scholarship_schools` | Which schools a scholarship is for | scholarship_id, school_id |
| `open_campus_events` | Calendar and reminders | school_id, campus_id, title_ja/en, start_at, end_at, place, is_online, for_international, reservation_url |

**Why `admissions` changed:** the HLD has one row per exam type. In real 募集要項, one admission route (e.g. 私費外国人留学生入試) combines several parts (EJU + documents + interview) with one set of dates. One row per route with a list of exam types matches the design's major page and compare table.

**Codes (`slug`, `code`):** short, fixed codes used in CSV files to link rows (e.g. a major row says which school it belongs to), because database ids are not known in advance. Added in migration 2.

**Search:** the name columns of schools, majors and scholarships have fuzzy-search indexes (PostgreSQL `pg_trgm`), so "Wasada" still finds Waseda.

## 3 · User activity

| Table | Purpose | Key columns |
|---|---|---|
| `favorites` | Saved schools, majors, scholarships, events | user_id, target_type, target_id · the same item can be saved only once |
| `compare_lists` | Saved compare selection | user_id, target_type, target_ids · **max 3** (database rule) |
| `comments` | Comments on school and major pages | user_id, target_type, target_id, body (**max 1,000 chars**), status (`visible`/`hidden`/`deleted`) |
| `reports` | A user reports a comment | reporter_id, comment_id, reason, status (`open`/`resolved`), action, handled_by |
| `data_reports` **(added)** | "Found wrong data? Tell us" on detail pages | target_type, target_id, message, status |
| `notifications_log` | Every reminder email sent, so none is sent twice | user_id, kind, target, remind_key (e.g. `2026-12-12:7`) |

Deleting a user deletes their favorites, saved words and sessions. Their comments stay, shown as anonymous (HLD §10).

## 4 · Japanese learning

| Table | Purpose | Key columns |
|---|---|---|
| `jp_items` | Study content: words and kanji from open datasets, grammar and texts by our team (step 3.1, `backend/data/japanese`) | **key** (fixed name, e.g. `kanji:募`; added in migration 4), level (3/2/1), category (`vocab`/`kanji`/`grammar`/`reading`), title, content_json, source |
| `hot_topics` | 3 AI topics per day, checked by an admin | topic_date, position (1–3), title_ja, summary_ja, source_url, status |
| `hot_topic_vocab` | Words in a topic | word, reading, meaning_en, jlpt_level |
| `saved_vocab` | A student's saved words (**copies**, so they survive tomorrow's update) | word, reading, meaning_en, source (`hot_topic`/`study`), from_topic_title, from_date |
| `saved_topics` **(added)** | The UI lets students bookmark a whole topic | topic_date, title_ja, summary_ja, source_url, vocab_json |

## 5 · Data pipeline (HLD flow F7)

| Table | Purpose | Key columns |
|---|---|---|
| `import_jobs` | Each CSV upload (later: crawler run) | kind, filename, status, rows_ok, rows_failed, error_log |
| `change_proposals` | Every change waits here for admin review | change_set_id, target_table, target_id, field, old_value, new_value, source, status (`pending`/`approved`/`rejected`) |
| `audit_log` | Who changed what, and when | admin_id, action, target, details |
| `job_runs` | Each scheduled job run (reminders, hot topics), shown on the admin dashboard; the newest 500 are kept | job, ok, message, ran_at |

**How a change reaches students:**

1. An admin creates a new record → saved as `draft`, which students can't see.
2. Edits to an existing record (admin form, CSV row, later the crawler) never touch the live row. Each changed field becomes one `change_proposal`.
3. An admin approves or rejects each one. Approved values are written, `last_verified_at` is updated, and the action is logged in `audit_log`.
4. Publishing a draft is also a proposal (field `status` → `published`).

## Changing the schema later

1. Edit a model in `backend/app/models/`.
2. `flask db migrate -m "short description"`: Alembic writes a new migration file.
3. Read the generated file, then run `flask db upgrade`.
4. Commit the model change and the migration file together. Teammates run `flask db upgrade` after `git pull`.
