# data/

| Folder | What's inside |
|---|---|
| `templates/` | Empty CSV templates (one per table) with one example row each, plus [how to fill them in](templates/README.md). |
| `real/` | The real data: 25 schools, their campuses and majors, and 10 scholarships. Claude's first draft (step 1.12); the team checks every row with [CHECKLIST.md](real/CHECKLIST.md) and then imports it through the admin page. |

The sample data used during development is **not** here. It's created by `flask seed` from `backend/app/seed/sample_data.py`. All sample schools are fictional.
