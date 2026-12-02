# Real data: team checklist (step 1.12)

The CSV files in this folder are **Claude's first draft** (2026-12-02). Claude wrote the rows from general knowledge, checked that every website address works, and **left blank** anything it wasn't sure about. Nothing here is checked against the official pages yet.

> **Rule (HLD §8):** a school is published only after a team member has checked it against the school's official pages, ideally the current 募集要項 (application guide for international students).

## How to work

1. Pick schools from the table below and put your name in **Checker**.
2. Open the school's official site. For each row in `schools.csv`, `campuses.csv` and `majors.csv`:
   - Check the names (Japanese and English), the city and the campus.
   - Fill in the blanks you can find: `tuition_yearly`, `entrance_fee`, `capacity`, `intl_quota`, `intl_student_page`, `has_dormitory`.
   - Change `source_url` from the top page to **the exact page** where you found the information.
3. Add `admissions.csv` rows (dates, EJU, JLPT) from the 募集要項, and `open_campus_events.csv` rows from the open campus page. Copy the headers from `data/templates/`.
4. Edit the CSV files in Excel or VS Code. Keep the file as **CSV UTF-8**. Don't run `build_drafts.py` again: it would overwrite your fixes.
5. Run the check: `cd backend` then `pytest tests/test_imports.py -k real_school`. It imports the files into the test database and lists every bad cell.
6. In the app: **Admin → CSV import**. Import in this order: schools → campuses → majors → admissions → open campus events → scholarships. Everything arrives as a **draft**.
7. Open each school, click **Publish**, and approve it in **Review changes**. Approving sets the "last checked" date.

## Things Claude was unsure about

- **Majors:** Claude added 1–4 majors per school. Faculty and department names change often, so check every one (for example: does 東京工科大学 コンピュータサイエンス学部 still have a single 学科?).
- **HAL東京 / HAL大阪:** check the exact 学科 names (`ゲーム制作学科`, `高度情報処理学科`) and the 4-year degree type.
- **辻調理師専門学校:** `調理師本科` is entered as 1 year with no degree. Check that.
- **福岡デザイン&テクノロジー専門学校** and **福岡短期大学:** no majors yet. Please add them.
- **福岡短期大学:** the website says it became co-ed and changed its name in April 2026. Check the official English name and the city (太宰府市?).
- **大阪公立大学:** the city is blank (campuses in 大阪市 and 堺市). Pick the main campus or add campuses.
- **Scholarships:** amounts are filled in only for JASSO (¥48,000), MEXT (¥117,000) and Rotary Yoneyama (¥100,000 for undergraduates). Check those too: they change. Check the official names of the school tuition reductions (東京工科大学, 日本工学院, 早稲田).
- **Not included:** 平和中島財団 (Claude couldn't confirm its website), plus ECC and 麻生 (their sites didn't respond). Add them if you want.

## Schools

| # | School | Type | Area | Checker | Done |
|---|---|---|---|---|---|
| 1 | 東京工科大学 | University | Tokyo | | ☐ |
| 2 | 東京大学 | University | Tokyo | | ☐ |
| 3 | 早稲田大学 | University | Tokyo | | ☐ |
| 4 | 慶應義塾大学 | University | Tokyo | | ☐ |
| 5 | 上智大学 | University | Tokyo | | ☐ |
| 6 | 明治大学 | University | Tokyo | | ☐ |
| 7 | 東洋大学 | University | Tokyo | | ☐ |
| 8 | 拓殖大学 | University | Tokyo | | ☐ |
| 9 | 大阪大学 | University | Osaka | | ☐ |
| 10 | 関西大学 | University | Osaka | | ☐ |
| 11 | 近畿大学 | University | Osaka | | ☐ |
| 12 | 大阪公立大学 | University | Osaka | | ☐ |
| 13 | 九州大学 | University | Fukuoka | | ☐ |
| 14 | 福岡大学 | University | Fukuoka | | ☐ |
| 15 | 西南学院大学 | University | Fukuoka | | ☐ |
| 16 | 日本工学院専門学校 | 専門学校 | Tokyo | | ☐ |
| 17 | 専門学校HAL東京 | 専門学校 | Tokyo | | ☐ |
| 18 | 文化服装学院 | 専門学校 | Tokyo | | ☐ |
| 19 | 辻調理師専門学校 | 専門学校 | Osaka | | ☐ |
| 20 | 専門学校HAL大阪 | 専門学校 | Osaka | | ☐ |
| 21 | 福岡デザイン&テクノロジー専門学校 | 専門学校 | Fukuoka | | ☐ |
| 22 | 大妻女子大学短期大学部 | 短期大学 | Tokyo | | ☐ |
| 23 | 戸板女子短期大学 | 短期大学 | Tokyo | | ☐ |
| 24 | 大阪女学院短期大学 | 短期大学 | Osaka | | ☐ |
| 25 | 福岡短期大学 | 短期大学 | Fukuoka | | ☐ |

## Scholarships

| # | Scholarship | Provider | Checker | Done |
|---|---|---|---|---|
| 1 | 文部科学省外国人留学生学習奨励費 | JASSO | | ☐ |
| 2 | 国費外国人留学生（学部・大使館推薦） | MEXT | | ☐ |
| 3 | ロータリー米山記念奨学金 | Foundation | | ☐ |
| 4 | 佐藤陽国際奨学財団 | Foundation | | ☐ |
| 5 | 共立国際交流奨学財団 | Foundation | | ☐ |
| 6 | 東京工科大学 授業料減免 | School | | ☐ |
| 7 | 日本工学院専門学校 学費減免 | School | | ☐ |
| 8 | 早稲田大学 学費減免奨学金 | School | | ☐ |
| 9 | 大阪大学 授業料免除 | School | | ☐ |
| 10 | 九州大学 授業料免除 | School | | ☐ |
