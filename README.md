# NxtStep

[![CI](https://github.com/XiaoPaing/next-step-japan-web-app/actions/workflows/ci.yml/badge.svg)](https://github.com/XiaoPaing/next-step-japan-web-app/actions/workflows/ci.yml)

A bilingual (English / 日本語) web app that helps international students in Japan find, compare and track universities, 専門学校, 短期大学 and scholarships, and study Japanese for JLPT N3–N1.

Group 6 (6班) graduation project · final presentation end of January 2027.

## Getting started

**New team member? Follow [docs/SETUP.md](docs/SETUP.md).** One script installs everything:

```bash
py scripts/setup.py          # Windows   (Mac: python3 scripts/setup.py)
```

The sections below are the details, for reference.

## Project folders

```
NxtStep/
├── frontend/   React + Vite + TypeScript (the website)
├── backend/    Flask REST API, database models, migrations, jobs
├── data/       CSV templates and seed files
└── docs/       HLD, UI design, development plan
```

| Document | What it is |
|---|---|
| [docs/SETUP.md](docs/SETUP.md) | Set up your PC and run the app. Start here. |
| [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md) | Phases, steps and decisions |
| [docs/DATABASE.md](docs/DATABASE.md) | Database tables explained, with a diagram |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Putting the app online (Vercel, Render, Neon, Brevo) |
| [docs/BACKUP.md](docs/BACKUP.md) | Backups: undoing mistakes with Neon, and starting again from the CSV files |
| [docs/USER_TEST.md](docs/USER_TEST.md) | First user test: tasks, notes sheet, feedback form |
| `docs/NxtStep – High-Level Design (HLD).pdf` | What the app does and how it is built |
| `docs/NxtStep Front-end Design-selection.pdf` | Screen designs |

## Tech stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, react-i18next
- **Backend:** Python, Flask, flask-smorest, SQLAlchemy, Alembic (Flask-Migrate), Flask-JWT-Extended
- **Database:** PostgreSQL (free cloud database on Neon; no local install)

## What you need to install

No Docker needed. Install these once:

| Tool | Version | Check with | Get it from |
|---|---|---|---|
| Git | any recent | `git --version` | git-scm.com |
| Node.js | 20 or newer | `node --version` | nodejs.org (LTS) |
| pnpm | 9 or newer | `pnpm --version` | run `corepack enable` (comes with Node) or `npm install -g pnpm` |
| Python | 3.12 or newer | `py --version` (Windows) / `python3 --version` (Mac) | python.org (on Windows tick **"Add python.exe to PATH"**) |

Recommended VS Code extensions: VS Code suggests them when you open the folder (listed in `.vscode/extensions.json`).

## Running the app

You need **two terminals**: one for the backend (Flask, port 5001) and one for the frontend (Vite, port 5173). Open the website at **http://localhost:5173**. The frontend passes `/api/...` requests on to the backend.

### Frontend (React website)

First time only:

```bash
cd frontend
pnpm install
```

Every time:

```bash
cd frontend
pnpm dev
```

Open http://localhost:5173. On the home page, the **Developer check** box shows whether the API and database are reachable (only in development).

Other commands:

```bash
pnpm test           # run all frontend tests
pnpm lint           # find code problems
pnpm typecheck      # check TypeScript types
pnpm build          # production build (into dist/)
```

### Backend (Flask API)

**Activating the virtual environment** depends on your terminal. After it works, your prompt starts with `(.venv)`:

| Terminal | Command |
|---|---|
| Git Bash (Windows) | `source .venv/Scripts/activate` |
| PowerShell (Windows) | `.venv\Scripts\Activate.ps1` |
| Command Prompt (Windows) | `.venv\Scripts\activate` |
| Mac / Linux | `source .venv/bin/activate` |

PowerShell error *"running scripts is disabled"*? Run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

In the commands below, `<activate>` means the command for your terminal.

First time only:

```bash
cd backend
py -m venv .venv                        # Mac: python3 -m venv .venv
<activate>
pip install -r requirements-dev.txt
cp .env.example .env                    # Command Prompt: copy .env.example .env
```

Then open `backend/.env` and paste your two Neon links (see [Database setup](#database-setup-neon)), create the tables, and add sample data:

```bash
flask db upgrade
flask seed
```

`flask seed` adds 5 **fictional** sample schools (one is a hidden draft), majors, admissions, open campus events, scholarships, Japanese study items and 3 hot topics, plus two demo accounts:

| Account | Email | Password |
|---|---|---|
| Student | `demo.student@example.com` | `nxtstep-demo` |
| Admin | `demo.admin@example.com` | `nxtstep-demo` |

Other commands:

```bash
flask seed --reset      # delete ALL data, then add fresh sample data (asks first)
flask create-admin      # create your own admin account (asks for email and password)
```

Every time:

```bash
cd backend
<activate>
flask run
```

- API: http://localhost:5001/api/v1/health
- API docs (Swagger): http://localhost:5001/api/docs

Tests and lint:

```bash
pytest              # run all tests
ruff check .        # find code problems
ruff format .       # auto-format code
```

Database commands:

```bash
flask db upgrade                       # bring your database up to date (run after git pull)
flask db migrate -m "what changed"     # after editing a model: create a migration file
flask db check                         # are the models and the database the same?
```

The schema is explained in [docs/DATABASE.md](docs/DATABASE.md).

### Database setup (Neon)

Each member uses their own free Neon database, so nobody's test data gets in anyone else's way.

1. Sign up at **neon.tech** and create a project named `nxtstep` (Postgres 16 or newer, region closest to Japan).
2. **Connect** → copy the connection link → paste it after `DATABASE_URL=` in `backend/.env`.
3. **Databases → New database** → `nxtstep_test` → **Connect** → choose `nxtstep_test` → paste after `TEST_DATABASE_URL=`.
4. Run `flask db upgrade`, then open http://localhost:5001/api/v1/health after `flask run`. It should show `"database": "ok"`.

The two links must be **different** databases. Tests delete everything in the test database.

## Team workflow

1. Pull the latest `main`: `git pull`
2. Make a branch for your work: `git switch -c feature/short-name`
3. Commit small, clear changes and open a pull request on GitHub
4. Another member reviews it before it is merged into `main`

Never commit `.env` files. They hold passwords and API keys. Share `.env.example` instead.
