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

## Checked on the official sites (2026-12-08)

Claude read the official sites of the team's two schools and replaced their rows with what the pages say. Every row has the page in `source_url`. **A team member still has to confirm them** before publishing.

**東京工科大学** (teu.ac.jp)
- Majors: all 12 undergraduate 学科 / 専攻 from the site. International quota (募集人員) from the 外国人留学生募集 page: CS 先進情報 7, 社会情報 3, メディア 10, 機械 3, 電気電子 3, 応用化学 2, 応用生物 10, デザイン 3. The 医療保健学部 (4 学科) is **not** in the international exam; its campus wasn't found.
- `admissions.csv`: the 2027 外国人留学生入試 (application 2026-09-28 to 10-02, result 2026-12-07; already over). Exam on 11-28 **or** 11-29 depending on the faculty, so `exam_date` is blank.
- Scholarship: the draft said "授業料減免", but the site says the program is a **スカラシップ** (¥780,000 a year for 4 years, one student per faculty, *not* a tuition reduction). Fixed.
- **Still blank, please fill from the 募集要項 PDF** (2027_ryugakusei_boshuyoko_web.pdf on the international page; Claude couldn't read the PDF):
  - fees (`entrance_fee`, `tuition_yearly`): the tuition page was empty;
  - EJU subjects for CS and 工学部;
  - the math course (コース1 or 2) for 応用生物 and デザイン, and "総合科目 **or** 数学" for メディア (only `japanese` is filled in);
  - English names: these are Claude's translations, so check the official English names;
  - dormitory.
- New faculty planned for April 2028: デジタルエンターテインメント学部（仮称）, 蒲田, 150 students. Not added yet.

**日本工学院専門学校** (neec.ac.jp)
- Majors: 26 学科 that are at the 蒲田 campus. These are the ones tagged 蒲田校のみ or 両校, plus untagged ones, which Claude assumes are at both campuses (please check). 八王子校のみ 学科 are left out (they belong to 日本工学院八王子専門学校). The 4 new 2027 学科 at 蒲田 are included and marked "New in April 2027".
- Fees for 2027 entrants from the tuition page: `entrance_fee` 200,000 and `tuition_yearly` = 1年次納入金合計 minus 入学金 (it includes small 諸費). Textbooks are extra. 機械設計科: the table was cut off, so its fees and years are blank.
- Years: from the fee tables (2-year courses are inferred from tables that show only 1年次 and 2年次). `degree` (専門士 / 高度専門士) is blank: the site doesn't say it.
- `admissions.csv`: 留学生入試 rounds 5–8 (the ones still open on 2026-12-08), for every 学科. Rounds 1–4 are over. Japanese requirement: one of JLPT N2+, EJU Japanese 200+, BJT 400+, JPT 525+, or 1 year at a Japanese language school. `jlpt_min_level` is blank because N2 is not the only way. 建築学科 also needs a 放送大学 eligibility check.
- Scholarship: the draft's "留学生学費減免" was **not found** on the site, so it was removed. The 学生寮奨学生制度 is for the 八王子 dormitory.
- Dormitories: 4 at 蒲田 (2 for women, 2 for men, with meals). The fees are in the 募集要項.
- English names are Claude's translations.

## Batch A: 7 Tokyo universities checked on the official sites (2026-12-09)

Claude replaced the draft rows with what the official HTML pages say, with the page in `source_url`. **Many fees and exam dates are only in each school's PDF guide (募集要項 / 学費一覧), which Claude can't read. They are blank: please fill them from the PDFs.** English names that the site doesn't give are Claude's translations.

| School | Majors | What's filled in | Still blank (fill from the PDF) |
|---|---|---|---|
| 東京大学 | 2 (文科各類, 理科各類) | Fees (¥282,000 + ¥642,960), EJU subjects, application 11/16–12/7 (closed) | exam and result dates; the 科類 list for 第1種 |
| 早稲田 | 13 学部 | which 学部 take the 外国学生入試, English programs | 学科, campus, fees, exam dates (the PDFs refuse downloads) |
| 慶應 | 10 学部 | application dates (医 7/3–7/14, others 10/14–10/28), SFC exam stops in 2027 | 学科, campus, fees, exam types, EJU subjects, exam and result dates |
| 上智 | 30 学科, all at 四谷 | 外国人入学試験 dates (closed), FLA round 2 (result 1/29), DGTech (new 2027) | fees, EJU subjects |
| 明治 | 29 (学科, or 学部 where there are no 学科) | campuses, 2 university scholarships | fees, exam dates, which 学科 take the 留学生入試 |
| 東洋 | 44 学科 with campus | tuition reduction (rate not published) | fees, exam dates, quotas |
| 拓殖 | 15 学科 with campus | fees, quotas, B/C round 2 dates (apply 1/12–1/18/2027), tuition reduction amounts, dorms | none |

Removed: the draft's "早稲田大学 学費減免奨学金", because that name isn't on the official site.

## Batch B: Osaka and Fukuoka universities checked on the official sites (2026-12-09)

Same method as batch A. Blank cells are facts that are only in PDFs; English names the sites don't give are Claude's translations.

| School | Majors | What's filled in | Still blank (fill from the PDF) |
|---|---|---|---|
| 大阪大学 | 2 (draft, unchanged) | nothing: the site showed only graduate-school content | everything: 学部/学科, 私費外国人留学生入試, fees |
| 関西大学 | 22 学科 with campus | 9月 and 11月 留学生入試 dates (both closed), which 学部 are document-only, 5 international dorms | places, exam subjects, EJU/JLPT, fees ([入試要項 PDF](https://files.microcms-assets.io/assets/76cac1d7ce9f4ad08d453f8f074f8419/dbe5556329784b19bb9c21128d18e460/2027_foreigner_yoko.pdf)) |
| 近畿大学 | 21 (学部; 学科 where fees differ) with campus | fees for every 学部 (June 2026 figures), 3 university scholarships | 学科 lists, 留学生入試 dates and subjects (要項 PDF on the international exam page), dorms |
| 大阪公立大学 | 40 学科/学類 with campus | fees (入学料 382,000 / 府民 282,000, 授業料 535,800) | 私費外国人留学生特別選抜: the site has been down since 2026-10-02; the temporary notice site is omu.moe |
| 九州大学 | 12 学部 | fees (2026), campus for most, October 2027 English programs (**apply 12/7–12/11/2026**), tuition exemption details | 学科, the April 私費外国人留学生入試 (PDF R9_shihi2-1.pdf), 2027 fee changes |
| 福岡大学 | 30 学科 | 前期/後期 留学生選抜 dates and exam types (both closed), 3 scholarships, dorms | campus, fees (the fee site didn't load), EJU subjects |
| 西南学院大学 | 12 学科 | 外国人入試 dates (closed, result 1/6/2027), fees, 3 international dorms | campus, EJU/JLPT (入試要項 PDF) |

## Batch C: vocational schools and junior colleges checked on the official sites (2026-12-09)

Same method. English names are blank or Claude's translations where the site gives none.

| School | Majors | What's filled in | Still blank |
|---|---|---|---|
| HAL東京 / HAL大阪 | 10 daytime 学科 each | fees (2027), 4-year = 高度専門士, 2-year = 専門士, 留学生 前期/後期 and overseas routes, Japanese requirement, HAL会奨学金 | exam dates (set one by one); night/Saturday courses left out (no student visa) |
| 文化服装学院 | 14 学科 | fees for 9 学科 (2027), 留学生入試 第2期/第3期 (**第3期 apply 1/6–1/15/2027**) | years, degree type, English names, fees for 5 学科 |
| 辻調理師専門学校 | 7 学科 with years | 留学生入試 open since 9/1 (some 学科 full) | degree type, fees, JLPT rules: all in the flipbook guide |
| 福岡デザイン&テクノロジー | 22 専攻 with years and degree | which 専攻 are full for April 2027 | fees, 留学生 exam dates |
| 大妻 短期大学部 | 2 コース | fees (2027), 留学生入試 Ⅰ/Ⅱ期 (**Ⅱ期 apply 1/6–1/12/2027**), GPA scholarship | 食と栄養 Ⅰ期 exam date (closed anyway) |
| 戸板女子短大 | 2 学科 (食物栄養科 removed: no intake from 2026) | fees (2027), exam types, 30% exemption | exam dates (an image on the site) |
| 大阪女学院短大 | 1 学科 | fees (check the table: the layout was unclear) | admissions (on oj-navi.net, not the official site) |
| 福岡短期大学 | 2 コース | fees, 外国人留学生特別入試 Ⅰ–Ⅳ期 (**Ⅲ期 apply 1/6–1/18/2027**), entrance fee waived | English name, address |

## Campus photos (`photo_url`, 2026-12-09)

Photos are linked from each school's **official website** (not copied), and the school page credits the site. Claude opened each image and checked that it shows the right campus, not a logo, an ad or people.

**Done (13):** 東京工科大学 (八王子), 日本工学院専門学校 (蒲田), 東京大学 (本郷 安田講堂), 明治, 慶應, 東洋 (白山), 大妻 (千代田), 関西, 大阪大学 (吹田 main gate), 近畿 (東大阪), 大阪女学院 (玉造), 福岡大学 (七隈), 西南学院.
- 関西 (`img_mv01`) and 西南学院 (`top_july_1`) are top-page slideshow images, and schools replace these. If one disappears, the banner just hides; pick a new one.
- 大妻's photo is large (1.8 MB), so it loads slowly on phones.

**No usable photo found (12). Please look on these sites yourselves:**
| School | Why |
|---|---|
| 早稲田 | the site refuses images shown on other sites |
| 上智 | the site builds its pages with JavaScript, so Claude couldn't read them |
| 拓殖 | only an illustrated map or tiny thumbnails |
| 九州大学, 大阪公立大学 | campus pages only have maps |
| 辻調, 戸板, 文化服装 | only interior photos (classrooms, museum) |
| HAL東京, HAL大阪 | only narrow cut-out images of the towers, too small for a banner |
| 福岡テック | only a 320 px photo of the building (too blurry) |
| 福岡短大 | only collages with people |

## Things Claude was unsure about

- **Majors:** Claude added 1–4 majors per school. Faculty and department names change often, so check every one (for example: does 東京工科大学 コンピュータサイエンス学部 still have a single 学科?).
- **HAL東京 / HAL大阪:** check the exact 学科 names (`ゲーム制作学科`, `高度情報処理学科`) and the 4-year degree type.
- **辻調理師専門学校:** `調理師本科` is entered as 1 year with no degree. Check that.
- **福岡短期大学:** the website says it became co-ed and changed its name in April 2026. The site confirms the name 福岡短期大学 (福岡女子短期大学 is a separate sister school); the English name and address are still to check.
- **大阪公立大学:** the city is blank; its 5 campuses are now in `campuses.csv`.
- **Scholarships:** amounts are filled in only for JASSO (¥48,000), MEXT (¥117,000) and Rotary Yoneyama (¥100,000 for undergraduates). Check those too: they change. Check the official names of the school tuition reductions (東京工科大学, 日本工学院, 早稲田).
- **Not included:** 平和中島財団 (Claude couldn't confirm its website), plus ECC and 麻生 (their sites didn't respond). Add them if you want.

## Schools

| # | School | Type | Area | Checker | Done |
|---|---|---|---|---|---|
| 1 | 東京工科大学 | University | Tokyo | Claude (site read 2026-12-08), team to confirm | ☐ |
| 2 | 東京大学 | University | Tokyo | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 3 | 早稲田大学 | University | Tokyo | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 4 | 慶應義塾大学 | University | Tokyo | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 5 | 上智大学 | University | Tokyo | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 6 | 明治大学 | University | Tokyo | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 7 | 東洋大学 | University | Tokyo | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 8 | 拓殖大学 | University | Tokyo | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 9 | 大阪大学 | University | Osaka | | ☐ |
| 10 | 関西大学 | University | Osaka | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 11 | 近畿大学 | University | Osaka | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 12 | 大阪公立大学 | University | Osaka | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 13 | 九州大学 | University | Fukuoka | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 14 | 福岡大学 | University | Fukuoka | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 15 | 西南学院大学 | University | Fukuoka | Claude (site read 2026-12-09), team to fill PDF gaps | ☐ |
| 16 | 日本工学院専門学校 | 専門学校 | Tokyo | Claude (site read 2026-12-08), team to confirm | ☐ |
| 17 | 専門学校HAL東京 | 専門学校 | Tokyo | Claude (site read 2026-12-09), team to fill gaps | ☐ |
| 18 | 文化服装学院 | 専門学校 | Tokyo | Claude (site read 2026-12-09), team to fill gaps | ☐ |
| 19 | 辻調理師専門学校 | 専門学校 | Osaka | Claude (site read 2026-12-09), team to fill gaps | ☐ |
| 20 | 専門学校HAL大阪 | 専門学校 | Osaka | Claude (site read 2026-12-09), team to fill gaps | ☐ |
| 21 | 福岡デザイン&テクノロジー専門学校 | 専門学校 | Fukuoka | Claude (site read 2026-12-09), team to fill gaps | ☐ |
| 22 | 大妻女子大学短期大学部 | 短期大学 | Tokyo | Claude (site read 2026-12-09), team to fill gaps | ☐ |
| 23 | 戸板女子短期大学 | 短期大学 | Tokyo | Claude (site read 2026-12-09), team to fill gaps | ☐ |
| 24 | 大阪女学院短期大学 | 短期大学 | Osaka | Claude (site read 2026-12-09), team to fill gaps | ☐ |
| 25 | 福岡短期大学 | 短期大学 | Fukuoka | Claude (site read 2026-12-09), team to fill gaps | ☐ |

## Scholarships

| # | Scholarship | Provider | Checker | Done |
|---|---|---|---|---|
| 1 | 文部科学省外国人留学生学習奨励費 | JASSO | | ☐ |
| 2 | 国費外国人留学生（学部・大使館推薦） | MEXT | | ☐ |
| 3 | ロータリー米山記念奨学金 | Foundation | | ☐ |
| 4 | 佐藤陽国際奨学財団 | Foundation | | ☐ |
| 5 | 共立国際交流奨学財団 | Foundation | | ☐ |
| 6 | 東京工科大学 外国人留学生スカラシップ制度 | School | Claude (site read 2026-12-08) | ☐ |
| 9 | 大阪大学 授業料免除 | School | | ☐ |
| 10 | 九州大学 授業料免除 | School | | ☐ |

## Batch D: data from the team's previous project (2026-12-10)

Source: the previous project's checked files (`D:\Nxt\backend\school_data\*.json`, checked by the team on 2026-11-12, using each school's official site plus shingakunet.com and passnavi.obunsha.co.jp). Claude converted them with a script; nothing was typed by hand.

**11 new schools**: 立教, 立命館, 関西学院, 京都先端科学, APU, 名古屋, 東北, 北海道, 大阪モード学園, 山野美容芸術短期大学, 京都光華短期大学部. That is 22 campuses and 216 majors, one per 学科 (or コース), with fees, years and campus.
- Fees follow this file's rule: `tuition_yearly` = first-year total minus the entrance fee. For the national universities (and 立命館, APU), the old data gave yearly tuition, which is used as is.
- `field` (the subject group) was chosen by keywords in the 学科 name. Please glance over it.
- `degree`: universities `bachelor`, junior colleges `associate`. For 専門学校 it is blank (the data doesn't say 専門士 / 高度専門士).
- A 学科 taught on more than one campus has no single campus; its campuses are listed in the description.
- Left out: 実践女子大学短期大学部 (the old data says it no longer takes students).
- `source_url` is the school's top page: the old data names the sites it used but not the exact pages.

**8 schools NxtStep already had** (早稲田, 明治, 東洋, 九州, 日本工学院, HAL東京, 文化服装学院, 大阪女学院): **only blank cells were filled** (214 cells: fees, years, campus), and 6 missing campuses were added. No existing value was changed. A faculty row (e.g. 早稲田 政治経済学部) was filled only where all its 学科 have the same value. 日本工学院 has three campuses: 蒲田, 八王子 (officially 日本工学院八王子専門学校) and 北海道 in 登別 (日本工学院北海道専門学校). A 学科 taught at both 蒲田 and 八王子 has one row per campus (code ending in `-hachioji`), with the same fees. 北海道 fees and 八王子 admission routes are still blank. 東京工科大学 医療保健学部 is on the 蒲田 campus.

**Not added** (the old data has them, NxtStep doesn't, so a decision is needed): 東洋 evening (イブニングコース) 学科, HAL東京 evening courses, 文化服装学院 Ⅱ部 (evening), 日本工学院's other 蒲田 courses, and 大阪女学院's three コース (folded into its one 学科).

**Scholarships**: the old project's scholarship list was sample data (for example, a "Sample Regional Bank" loan, and a Kobe amount that was wrong), so it was not copied. Two of its schemes were checked on the official pages and added: APU 国際学生授業料減免制度（学部） and 神戸市留学生奨学金 (KICC). Not added: Atsumi (doctoral students only), "Waseda Tuition Waiver" (not on Waseda's site), and the fake loan.

## Batch E: logos, photos, campuses and international quotas (2026-12-21)

Claude filled empty cells automatically from public sources. **No existing value was changed.** What came from where:

**Logos (`emblem_url`, 26 schools)**: the square icon each school's own website gives phones (`apple-touch-icon`), or the crest on Wikimedia Commons (立教, 東洋). Wide wordmarks were not used, because the site shows logos in a circle. Each was looked at in a circle before choosing. No square logo was found for 上智, 明治, 関西, HAL東京, HAL大阪, 大妻, 大阪女学院, 福岡短大, 立命館 and 北海道, so those keep the 大 / 専 / 短 letter.

**Campus photos (`photo_url`, 19 more, 32 in all)**: free photos from Wikimedia Commons. Their licence (CC BY / CC BY-SA) requires naming the photographer, so `photo_credit` says who took the photo and under which licence. The school page shows it under the photo and links to the photo's Commons page. HAL大阪 and 大阪モード学園 share a building, so they use the same photo. Still no photo: HAL東京, 福岡デザイン&テクノロジー, 東北大学, 京都光華.

**International quota (`intl_quota`, 367 majors)**: from JAPAN STUDY SUPPORT (jpss.jp), each faculty's 留学生 募集定員. The page used for every major is listed in `research/jpss_used.csv`, and the raw data is in `research/jpss_faculties.json`.
- `intl_quota_few` = the school writes **若干名** (a few) instead of a number (248 majors).
- `intl_quota_whole_faculty` = the number is for the **whole faculty (学部)**, not only this 学科. The site shows "90 seats (whole faculty)". jpss.jp only gives faculty numbers.
- English-taught programmes on jpss.jp (PEARL, GIGA, 国際コース and similar) were **not** applied to normal faculties.
- Some numbers are for 2025 or 2026 entry (jpss.jp shows the year); most are for 2027.

**Fees (81 entrance fees, 58 tuitions)**: also from jpss.jp, **only where our cell was empty**, and never for 医 / 歯 / 薬 / 獣医 faculties, where fees differ a lot. jpss.jp gives one fee per faculty.

**Campuses**: 16 new campuses for the 10 schools that had none, and 20 street addresses. Each address was found on the school's official access page or on jpss.jp. Addresses that couldn't be confirmed are left blank (only the city is filled): 拓殖 八王子, 東大 駒場, 近大 おおさかメディカル / 福岡, 福岡短大. 89 majors were linked to their campus where the school has one campus, and 東大's 文科 / 理科 were linked to 駒場, where the first two years are taught.

**Capacity (定員)** is still empty. The public sources give it per faculty, or only as a 4-year total, and converting that was not reliable, so the site says "Ask the school" instead of showing a guess. To fill it, copy 入学定員 from each school's 情報公表 page and tick `capacity_whole_faculty` when the number is for the whole 学部.

**How to bring this to the live site**: Admin → CSV import: `schools.csv` → `campuses.csv` → `majors.csv`. For published schools, every changed value goes to **Review changes**. Use the new **"Approve all CSV import changes shown"** button there (it handles up to 200 at a time; press it again until nothing is left). Changes found automatically are not included in that button.
