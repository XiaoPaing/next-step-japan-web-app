# CSV templates: how to fill them in

One file per kind of data. Each template has the column names in row 1 and **one example row** (fictional). Delete the example row before you upload your own data.

Fill them in with Excel or Google Sheets, then save or download as **CSV (UTF-8)**.

| File | One row = | Links to |
|---|---|---|
| `schools.csv` | one school | — |
| `campuses.csv` | one campus | its school (`school_slug`) |
| `majors.csv` | one major / department (学科) | its school (`school_slug`) and campus (`campus_name_ja`) |
| `admissions.csv` | one admission route of a major for one year | its major (`school_slug` + `major_code`) |
| `scholarships.csv` | one scholarship | schools it is for (`school_slugs`, optional) |
| `open_campus_events.csv` | one open campus / info session | its school (`school_slug`) |

Fill them in **in this order**: schools → campuses → majors → admissions → scholarships → events. Later files point to codes from earlier ones.

## Writing values

| Kind of value | How to write it | Example |
|---|---|---|
| Code (`slug`, `code`) | lower case, numbers and `-` only, unique, **never change it later** | `minato-intl`, `computer-science` |
| Yes / no | `yes` or `no` | `yes` |
| Money | yen, digits only, no `¥` or commas | `1380000` |
| Date | `YYYY-MM-DD` | `2027-01-09` |
| Date + time | `YYYY-MM-DD HH:MM`, **Japan time**, 24-hour | `2026-12-12 13:30` |
| JLPT level | `N1` … `N5`, or empty if not required | `N2` |
| List | values separated by `;` | `eju;documents;interview` |
| Text in two languages | a `_ja` and an `_en` column; fill both when you can | `name_ja` / `name_en`, `tags_ja` / `tags_en` |
| Unknown | leave the cell **empty**. Never guess. | |

Every row should have a `source_url`: the official page or 募集要項 PDF you copied the data from. Admins check against it, and students see it on the site.

**`photo_url`** (schools): the full address of a campus photo **on the school's official website** (right-click the photo → *Copy image address*). Pick a photo of the campus or buildings, not a logo, an ad or a photo of people. The school page loads it from the school's site and shows "Photo: (school) official website" under it. If the school changes or removes the photo, it simply disappears, so check the photos now and then.

## Allowed values

**`type`** (schools): `university` (大学) · `junior_college` (短期大学) · `vocational` (専門学校) · `college`

**`ownership`**: `national` (国立) · `public` (公立) · `private` (私立)

**`prefecture`**: lower-case English name: `tokyo`, `osaka`, `kyoto`, `fukuoka`, `kanagawa`, `hokkaido`, ... (all 47 are listed in `backend/app/prefectures.py`)

**`field`** (majors): `it` · `business` · `design` · `japanese` · `engineering` · `law` · `economics` · `humanities` · `science` · `health` · `tourism` · `other`

**`degree`** (majors): `bachelor` (学士) · `associate` (短期大学士) · `diploma` (専門士) · `advanced_diploma` (高度専門士)

**`exam_types`** (admissions, a list): `eju` · `own_exam` (学校独自試験) · `interview` (面接) · `essay` (小論文) · `documents` (書類選考)

**`eju_subjects`** (admissions, a list): `japanese` (日本語) · `science` (理科) · `japan_and_world` (総合科目) · `math1` (数学コース1) · `math2` (数学コース2)

**`provider_type`** (scholarships): `government` (incl. JASSO) · `private_foundation` · `local_government` · `school`

**`amount_type`** (scholarships): `monthly` · `yearly` · `one_time` · `tuition_reduction` (then fill `reduction_rate` as a percent, e.g. `30`, and leave `amount` empty)

## Tips

- **Excel shows 日本語 as garbled characters?** Open the file through *Data → From Text/CSV* and pick *UTF-8*. The templates are saved so Excel normally opens them correctly.
- **Excel changes `2027-01-09` to `2027/1/9`?** That's fine. The importer accepts both.
- **Excel removes leading zeros or turns long numbers into `1.38E+06`?** Format the column as *Text* before typing.
- One school can have many majors, and one major can have several admission routes (e.g. 一般 and 推薦). Use one row for each.
## Importing (admin page → CSV import)

1. Choose the type, choose the file, click **Check file**. Nothing is saved yet: you see how many rows are new, changed or unchanged, and every error with its row and column.
2. Fix the errors in the file (or not: rows with errors are simply skipped), then click **Import**.
3. New rows become **drafts**. Rows for records that are already **published** don't change them: they go to **Review changes** for approval.

Good to know:

- **An empty cell means "not provided": it never deletes an existing value.** To clear a value, edit it on the admin page.
- Uploading a file again doesn't create duplicates. Rows are matched by their codes (`slug`; school + `code` for majors; major + year + `name_ja` for admission routes; school + `title_ja` + `start_at` for events).
- Files saved by Japanese Excel (Shift-JIS) work as well as CSV UTF-8.
- At most 5 MB and 5,000 rows per file.
