"""NxtStep one-command setup. Safe to run again at any time.

    Windows:  py scripts/setup.py
    Mac:      python3 scripts/setup.py

What it does:
  1. Checks that Git, Python 3.12+, Node 20+ and pnpm are installed.
  2. Backend: creates backend/.venv and installs the Python libraries.
  3. Creates backend/.env from .env.example (with a random SECRET_KEY) if missing.
  4. Frontend: installs the JavaScript libraries (pnpm install).
  5. If your Neon link is in backend/.env: creates the tables and adds sample data.

Only uses the Python standard library, so it runs before anything is installed.
"""

from __future__ import annotations

import os
import re
import secrets
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
VENV = BACKEND / ".venv"
ENV_FILE = BACKEND / ".env"
IS_WINDOWS = os.name == "nt"
VENV_PYTHON = VENV / ("Scripts/python.exe" if IS_WINDOWS else "bin/python")

problems: list[str] = []


def say(tag: str, text: str) -> None:
    # Plain ASCII tags: some Windows terminals can't print symbols like a check mark.
    print(f"  [{tag}] {text}", flush=True)


def heading(text: str) -> None:
    print(f"\n== {text} ==", flush=True)


def run(cmd: list[str], cwd: Path, quiet: bool = False) -> subprocess.CompletedProcess:
    return subprocess.run(
        cmd,
        check=False,  # we look at returncode ourselves
        cwd=cwd,
        text=True,
        encoding="utf-8",
        errors="replace",
        capture_output=quiet,
    )


def version_of(cmd: str) -> tuple[str, tuple[int, ...]] | None:
    path = shutil.which(cmd)
    if not path:
        return None
    out = run([path, "--version"], ROOT, quiet=True).stdout.strip()
    numbers = re.search(r"(\d+)\.(\d+)", out)
    return out, tuple(int(n) for n in numbers.groups()) if numbers else (0, 0)


def check_tools() -> bool:
    heading("1/5 Checking tools")
    ok = True

    py = sys.version_info
    if py >= (3, 12):
        say("ok", f"Python {py.major}.{py.minor}.{py.micro}")
    else:
        say(
            "!!",
            f"Python {py.major}.{py.minor} is too old. Install 3.12 or newer (python.org).",
        )
        ok = False

    for cmd, minimum, hint in [
        ("git", (2, 0), "Install from git-scm.com"),
        ("node", (20, 0), "Install the LTS version from nodejs.org"),
        ("pnpm", (9, 0), "Run:  corepack enable   (or: npm install -g pnpm)"),
    ]:
        found = version_of(cmd)
        if not found:
            say("!!", f"{cmd} not found. {hint}")
            ok = False
        elif found[1] < minimum:
            say(
                "!!",
                f"{cmd} {found[0]} is too old (need {'.'.join(map(str, minimum))}+). {hint}",
            )
            ok = False
        else:
            say("ok", f"{cmd} {found[0]}")
    return ok


def setup_backend() -> bool:
    heading("2/5 Backend libraries")
    if not VENV_PYTHON.exists():
        say("..", "Creating backend/.venv")
        if run([sys.executable, "-m", "venv", str(VENV)], BACKEND).returncode != 0:
            problems.append("Could not create backend/.venv")
            return False
    say("..", "Installing Python libraries (first time takes a minute)")
    result = run(
        [
            str(VENV_PYTHON),
            "-m",
            "pip",
            "install",
            "-q",
            "--disable-pip-version-check",
            "-r",
            "requirements-dev.txt",
        ],
        BACKEND,
    )
    if result.returncode != 0:
        problems.append("pip install failed (see the messages above)")
        return False
    say("ok", "Backend libraries installed")
    return True


def setup_env_file() -> None:
    heading("3/5 backend/.env")
    if ENV_FILE.exists():
        say("ok", "backend/.env already exists (not changed)")
        return
    text = (BACKEND / ".env.example").read_text(encoding="utf-8")
    text = text.replace("SECRET_KEY=change-me", f"SECRET_KEY={secrets.token_hex(32)}")
    ENV_FILE.write_text(text, encoding="utf-8")
    say("ok", "Created backend/.env with a random SECRET_KEY")


def setup_frontend() -> bool:
    heading("4/5 Frontend libraries")
    pnpm = shutil.which("pnpm")
    if not pnpm:
        problems.append("pnpm not found, frontend not installed")
        return False
    say("..", "Running pnpm install")
    if run([pnpm, "install"], FRONTEND).returncode != 0:
        problems.append("pnpm install failed (see the messages above)")
        return False
    say("ok", "Frontend libraries installed")
    return True


def read_env() -> dict[str, str]:
    values: dict[str, str] = {}
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                key, _, value = line.partition("=")
                values[key.strip()] = value.strip()
    return values


def setup_database() -> None:
    heading("5/5 Database")
    env = read_env()
    if not env.get("DATABASE_URL"):
        say("!!", "No DATABASE_URL in backend/.env yet.")
        say(
            "  ", "Paste your Neon links into backend/.env (see docs/SETUP.md, step 3),"
        )
        say("  ", "then run this script again.")
        problems.append("Database not connected yet (DATABASE_URL is empty)")
        return
    if env.get("DATABASE_URL") == env.get("TEST_DATABASE_URL"):
        say("!!", "DATABASE_URL and TEST_DATABASE_URL are the same database!")
        say(
            "  ",
            "Tests delete everything in TEST_DATABASE_URL. Use nxtstep_test for it.",
        )
        problems.append("TEST_DATABASE_URL must be a different database")
        return

    flask = [str(VENV_PYTHON), "-m", "flask"]
    say("..", "Creating / updating tables (flask db upgrade)")
    if run([*flask, "db", "upgrade"], BACKEND, quiet=True).returncode != 0:
        say("!!", "flask db upgrade failed. Check the Neon link in backend/.env.")
        problems.append("Could not connect to the database")
        return
    say("ok", "Tables are up to date")

    seed = run([*flask, "seed"], BACKEND, quiet=True)
    if seed.returncode == 0:
        say("ok", "Sample data added (demo.student@example.com / nxtstep-demo)")
    elif "already has data" in (seed.stdout + seed.stderr):
        say("ok", "Sample data already there (not changed)")
    else:
        say("!!", "flask seed failed:")
        print(seed.stdout, seed.stderr)
        problems.append("flask seed failed")

    if not env.get("TEST_DATABASE_URL"):
        say("!!", "TEST_DATABASE_URL is empty: database tests will be skipped.")


def main() -> int:
    print("NxtStep setup")
    if not check_tools():
        print(
            "\nInstall the missing tools above, open a NEW terminal, and run this again."
        )
        return 1
    if setup_backend():
        setup_env_file()
    setup_frontend()
    if VENV_PYTHON.exists():
        setup_database()

    print()
    if problems:
        print("Setup finished with problems:")
        for problem in problems:
            print(f"  - {problem}")
        print("See docs/SETUP.md (Troubleshooting).")
        return 1

    activate = (
        "source .venv/Scripts/activate" if IS_WINDOWS else "source .venv/bin/activate"
    )
    print("All set! Start the app in two terminals:")
    print(f"  Terminal 1:  cd backend   then  {activate}   then  flask run")
    print("  Terminal 2:  cd frontend  then  pnpm dev")
    print("  Open http://localhost:5173")
    print("(PowerShell: activate with  .venv\\Scripts\\Activate.ps1)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
