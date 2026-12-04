# First user test (step 2.6)

**Goal:** watch 3–5 real students use the live site, write down where they get
stuck, and fix the biggest problems before Phase 3.

We are testing **the website, not the students**. If someone gets stuck, that is
a problem we need to find, not their mistake.

Plan about **1 hour of preparation** and **25 minutes per student**.

---

## 1. Before the test (team leader, once)

### 1.1 Gate 2: a reminder email for a favorited open campus

Phase 2 is finished when this works on the **live** site:

1. Sign in as `demo.admin@example.com` → **Admin → Schools** → open a
   **published** school → **Add event**:
   - start date: **exactly 7 days from today** (Japan date);
   - title: `TEST – remove me`.

   Save (it starts as a draft) → **Publish** → **Admin → Review changes** → approve it.
   The event is now published.
2. Sign out. Sign in with **your own** account (email confirmed, reminders on 7 and 1 days).
   Add that school to **favorites** (♡).
3. GitHub → **Actions → Daily reminders → Run workflow**. When it is green, open
   the run: the log shows `"users_emailed": 1` (or more).
4. Check your inbox (and spam): an email lists the test event.
5. **Clean up:** as demo.admin, open the test event → **Unpublish** (hidden at
   once). Otherwise the testers will see it.

Running the job twice on the same day is safe: nobody gets the same reminder twice.

### 1.2 Make the feedback form

1. Go to <https://forms.google.com> with the team's Google account → **Blank form**.
2. Title: `NxtStep – feedback`. Copy the questions from [section 5](#5-feedback-form-questions).
3. Settings: **don't** collect email addresses (answers are anonymous).
4. Click **Send** → link icon → **Shorten URL** → copy the link (`https://forms.gle/...`).
5. Vercel → your project → **Settings → Environment Variables** → add
   `VITE_FEEDBACK_URL` = that link → **Deployments → ⋯ → Redeploy**.
   A **"Send feedback"** link now appears in the footer of every page.

### 1.3 Find the testers

- **3–5 students** who could really use NxtStep: international students
  thinking about a vocational school or university in Japan.
  **Not** our team members, who know the site too well.
- At least **2 of them on a phone**.
- At least **1 who prefers Japanese**, to check the Japanese version.

### 1.4 On the test day

- Open the site **5 minutes before**. The free Render server sleeps and needs up to
  a minute to wake up.
- Print one **notes sheet** ([section 4](#4-notes-sheet)) per student.
- Roles: one **guide** (reads the tasks, stays quiet otherwise) and one
  **note taker**. One person can do both.

---

## 2. Running one session (25 minutes)

### Say this at the start (2 min)

> Thank you for helping! NxtStep is our graduation project: a website that helps
> international students find schools and scholarships in Japan.
> We are testing the website, not you, so there are no wrong answers.
> Please **say what you think out loud** while you use it: what you look for,
> what surprises you, what is confusing.
> I will mostly stay quiet, because we want to see how the site works without help.
> You'll sign up with your own email. We use it only for this test, and you can
> delete your account any time (My page → Account).

### During the tasks (15 min)

- Read one task at a time from [section 3](#3-tasks-for-the-student). Let them
  read it too (show the card).
- **Don't help, and don't point.** If they ask "Where do I click?", answer:
  "What would you try?". Help only after about 2 minutes stuck, and write
  down that you helped.
- Write down **what they do and say**, not what you think ("Looked for the
  heart button for 40 s", not "bad design").

### At the end (8 min)

1. Ask: "What was the most confusing moment?" and "What would make you use this
   for real?"
2. Ask them to fill in the feedback form ("Send feedback" in the footer). Leave them alone while they do it.
3. Thank them. Ask if they want to keep or delete their account.

---

## 3. Tasks for the student

Show one card at a time. They describe **goals**, not buttons, so we can see
whether the student finds the way by themselves.

| # | Task (read aloud) | Success = |
|---|---|---|
| T1 | "Create an account and confirm your email." | Signed up, clicked the link in the email (spam counts). |
| T2 | "Find a school where you could study something you are interested in." | Opened a school page that fits what they said. |
| T3 | "Save two schools so you can find them again later." | Two favorites, and they can show them on My page. |
| T4 | "Compare two or three schools side by side. Which one is cheaper?" | Compare page opened; they name the cheaper school. |
| T5 | "Find a scholarship you could apply for." | Opened a scholarship page; can say the deadline or amount. |
| T6 | "Find an open campus next month and put it in your own calendar." | Google Calendar link or `.ics` download worked. |
| T7 | "Make sure you get an email 3 days before an open campus." | Reminders page: 3 days ticked, saved. |
| T8 | "Switch the website to Japanese (or back to English)." | Language switched; they keep using the site in it. |

If time is short, skip T5 and T8.

---

## 4. Notes sheet

One sheet per student. Use a code (S1, S2, …), **never names or emails**:
the notes go into git.

```
Student: S__   Date: ____   Device: phone / PC   Language: EN / JA
Japanese level (JLPT): ____   Looking for: vocational school / university / both

Task | Done? (✓ / with help / ✗) | Time | What happened (actions + quotes)
T1   |                           |      |
T2   |                           |      |
T3   |                           |      |
T4   |                           |      |
T5   |                           |      |
T6   |                           |      |
T7   |                           |      |
T8   |                           |      |

Most confusing moment (their words):
What would make them use it for real:
Bugs seen (page + what happened):
```

---

## 5. Feedback form questions

Copy into Google Forms. Each question in both languages.

**Linear scale 1–5 (1 = strongly disagree, 5 = strongly agree)**

1. It was easy to find a school that fits me. / 自分に合う学校を見つけやすかった。
2. The school information was clear and useful. / 学校の情報はわかりやすく、役に立った。
3. Saving and comparing schools was easy. / 学校の保存と比較は簡単だった。
4. The open campus calendar was useful. / オープンキャンパスのカレンダーは役に立った。
5. I would trust the information on this site. / このサイトの情報を信頼できる。
6. The site worked well on my device. / 自分の端末でサイトが問題なく動いた。
7. I would recommend NxtStep to a friend. / NxtStep を友だちにすすめたい。

**Multiple choice**

8. Which device did you use? / 使った端末: Phone / スマホ · PC / パソコン · Tablet / タブレット
9. Which language did you use? / 使った言語: English · 日本語 · Both / 両方

**Paragraph (free text)**

10. What was the most confusing part? / いちばんわかりにくかったところは？
11. What is missing that you would need? / 足りない機能や情報は？
12. Anything else? / その他、自由にどうぞ。

---

## 6. After the test: choosing what to fix

1. Copy every problem from the notes sheets and the form into the table below
   (one row per problem, not per student).
2. Count how many students hit it, and rate it:
   - **3 Blocker:** they could not finish a task.
   - **2 Major:** they finished, but with help or after a long struggle.
   - **1 Minor:** small confusion or a wording issue.
3. Sort by **severity × number of students**. The top 3–5 rows are what we fix
   in this step. Tell Claude these rows (no names or emails).

Save the result as `docs/user-test-results.md`:

```
| # | Problem (page, what happened) | Students | Severity | Fix idea |
|---|---|---|---|---|
| 1 | Search: didn't see the city filter on phone | 3/5 | 2 | Show filters button at the top |
| … |   |   |   |   |

Form averages (1–5): Q1 _ Q2 _ Q3 _ Q4 _ Q5 _ Q6 _ Q7 _
Testers: 5 (3 phone, 2 PC; 1 in Japanese)   Dates: ____
```

Step 2.6 is done when the top problems are fixed and pushed. Phase 2 is done
when Gate 2 (1.1 above) also worked.
