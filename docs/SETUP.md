# NxtStep – Setup guide for team members

Follow these steps once on your own PC. It takes about **30 minutes**, mostly installing tools. At the end you'll have the website running at http://localhost:5173 with your own private database.

No Docker needed. Windows and Mac both work.

---

## Step 1 · Install the tools (once)

| Tool | Windows | Mac | Check it worked |
|---|---|---|---|
| **Git** | git-scm.com → Download (keep the default options) | Usually already installed. If not, run `xcode-select --install` | `git --version` |
| **Node.js** (LTS) | nodejs.org → LTS installer | nodejs.org → LTS installer | `node --version` → v20 or higher |
| **pnpm** | In a terminal: `corepack enable` | In Terminal: `corepack enable` | `pnpm --version` → 9 or higher |
| **Python** 3.12+ | python.org → Download. ⚠️ Tick **"Add python.exe to PATH"** | python.org → Download | Windows: `py --version` · Mac: `python3 --version` |
| **VS Code** | code.visualstudio.com | code.visualstudio.com | — |

**Close and reopen your terminal after installing**, so it finds the new tools.

`corepack enable` says *permission denied*? Use `npm install -g pnpm` instead. (On Mac, if that also fails: `sudo npm install -g pnpm`.)

## Step 2 · Download the project

Choose a folder (for example `D:\` on Windows or your home folder on Mac), then:

```bash
git clone https://github.com/XiaoPaing/next-step-japan-web-app.git
cd next-step-japan-web-app
```

Open the folder in VS Code (**File → Open Folder**). If VS Code asks *"install the recommended extensions?"*, click **Install**.

## Step 3 · Create your own database on Neon (free)

Each member has their **own** database, so nobody's test data gets in anyone else's way.

1. Go to **neon.tech** → Sign up (logging in with GitHub is easiest).
2. **Create project**: name `nxtstep`, Postgres **16** (newer is fine), region closest to Japan (e.g. Asia Pacific / Singapore).
3. You need **two** databases:
   - the one Neon made for you (usually `neondb`): the app's data
   - a new one: **Databases → New database** → name it `nxtstep_test`. This one is for automatic tests only.
4. Keep the Neon page open. You'll copy the links in step 4.

## Step 4 · Run the setup script

In the project folder:

```bash
py scripts/setup.py          # Windows
python3 scripts/setup.py     # Mac
```

The first run installs everything and creates `backend/.env`. It stops at **"5/5 Database"**, which is expected. Now:

1. Open `backend/.env` in VS Code.
2. In Neon click **Connect**, choose the normal database (`neondb`), copy the link and paste it after `DATABASE_URL=`
3. In Neon click **Connect** again, choose **`nxtstep_test`**, copy that link and paste it after `TEST_DATABASE_URL=`
4. Save the file and run the script **again**:

```bash
py scripts/setup.py          # Windows
python3 scripts/setup.py     # Mac
```

This time it creates the tables, adds sample data and ends with **"All set!"**.

> ⚠️ Never share your `.env` file or paste its links in chat. They contain your database password. Git ignores `.env`, so it never goes to GitHub.

## Step 5 · Start the app

You need **two terminals** (in VS Code: **Terminal → New Terminal**, then the **+** button for a second one).

**Terminal 1, backend:**

```bash
cd backend
source .venv/Scripts/activate      # Git Bash (Windows)
# .venv\Scripts\Activate.ps1       # PowerShell (Windows)
# source .venv/bin/activate        # Mac
flask run
```

**Terminal 2, frontend:**

```bash
cd frontend
pnpm dev
```

Open **http://localhost:5173**. The **Developer check** box on the home page should show two green dots: **API ok** and **Database ok**.

Demo accounts (sign-in arrives in step 1.2): `demo.student@example.com` and `demo.admin@example.com`, password `nxtstep-demo`.

## Step 6 · Check that everything works

Run the tests once. Both should pass:

```bash
cd backend        # with (.venv) active
pytest            # backend: all passed (takes about a minute)

cd ../frontend
pnpm test         # frontend: all passed
```

✅ **Done!** Tell the team you're set up. That's the Phase 0 gate: *every member runs the app locally*.

---

## Every day

```bash
git pull                      # get everyone's latest changes
py scripts/setup.py           # Mac: python3 ...  (installs new libraries, updates your tables)
```

Then start the two terminals as in step 5. Running the setup script after `git pull` is always safe. It only installs or updates what changed.

## Working with git (team rules)

1. `git pull` first.
2. Make a branch: `git switch -c feature/short-name`
3. Commit small changes with clear messages: `git add .` then `git commit -m "Add school filter"`
4. `git push -u origin feature/short-name`, then open a **pull request** on GitHub.
5. Wait for the **CI check** to turn green ✅, and for one teammate to review.
6. Merge into `main`.

**What is the CI check?** Every time anyone pushes, GitHub runs all the tests automatically (see the **Actions** tab on GitHub). ❌ red means something broke. Click it to see which test failed.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `py: command not found` (Windows) | Reinstall Python and tick **"Add python.exe to PATH"**, or try `python` instead of `py`. |
| `pnpm: command not found` | Run `corepack enable` (or `npm install -g pnpm`), then open a **new** terminal. |
| `source: command not found` / activate does nothing | You're in a different terminal type. Git Bash: `source .venv/Scripts/activate` · PowerShell: `.venv\Scripts\Activate.ps1` · Command Prompt: `.venv\Scripts\activate` |
| PowerShell: *"running scripts is disabled on this system"* | Run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `flask: command not found` | The virtual environment isn't active. Activate it first (your prompt starts with `(.venv)`). |
| Setup script: *"Could not connect to the database"* | Check the links in `backend/.env`: no spaces or quotes, the whole link on one line, starting with `postgresql://`. |
| Developer check: **API not reachable** | Terminal 1 isn't running `flask run`, or it stopped with an error. Look at that terminal. |
| Developer check: **Database error** | Neon may be waking up (free databases sleep when unused). Refresh after a few seconds. |
| `Address already in use` / port 5001 or 5173 busy | The app is already running in another terminal. Close it, or press `Ctrl + C` there. |
| `pytest`: database tests skipped | `TEST_DATABASE_URL` is empty in `backend/.env`. |
| Excel shows Japanese as garbled characters in CSV files | See `data/templates/README.md` → Tips. |

Still stuck? Copy the **exact** error message and ask the team (or Claude).
