# NxtStep

A bilingual (English / 日本語) web app that helps international students in Japan find, compare and track universities, 専門学校, 短期大学 and scholarships, and study Japanese for JLPT N3–N1.

Group 6 (6班) graduation project · final presentation end of January 2027.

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
| [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md) | Phases, steps and decisions. Start here. |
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

Recommended VS Code extensions: Python, ESLint, Tailwind CSS IntelliSense, EditorConfig.

## Running the app

> The frontend arrives in step 0.5, and the full setup guide in step 0.6.

### Backend (Flask API)

First time only:

```bash
cd backend
py -m venv .venv                        # Mac: python3 -m venv .venv
.venv\Scripts\activate                  # Mac: source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env                  # Mac: cp .env.example .env
```

Every time:

```bash
cd backend
.venv\Scripts\activate                  # Mac: source .venv/bin/activate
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

## Team workflow

1. Pull the latest `main`: `git pull`
2. Make a branch for your work: `git switch -c feature/short-name`
3. Commit small, clear changes and open a pull request on GitHub
4. Another member reviews it before it is merged into `main`

Never commit `.env` files. They hold passwords and API keys. Share `.env.example` instead.
