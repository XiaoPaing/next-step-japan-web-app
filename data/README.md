# data/

| Folder | What's inside |
|---|---|
| `templates/` | Empty CSV templates (one per table) with one example row each, plus [how to fill them in](templates/README.md). |
| `schools/` | *(later)* The team's real CSV files for the ~25 schools and 10–20 scholarships. They're imported through the admin page (step 1.12). |

The sample data used during development is **not** here. It's created by `flask seed` from `backend/app/seed/sample_data.py`. All sample schools are fictional.
