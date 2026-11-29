# Settings for the `flask` command. Safe to commit (no secrets here).
# Secrets go in .env, which is never committed.
FLASK_APP=app
FLASK_DEBUG=1
# 5001, not 5000: macOS uses port 5000 for AirPlay.
FLASK_RUN_PORT=5001
