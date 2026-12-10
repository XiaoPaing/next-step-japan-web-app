# Security

How NxtStep protects its users, checked in the security pass on 2026-12-09.
Keep this file up to date when you change sign-in, roles, uploads or settings.

## What protects what

| Risk | Protection | Where |
|---|---|---|
| Stolen passwords | Passwords are stored only as **argon2** hashes. | `backend/app/security.py` |
| Password guessing | Login: 5 tries per minute per IP. Sign-up, reset and emails are limited too. | `backend/app/api/auth.py` |
| Finding out who has an account | Login and "forgot password" give the same answer for unknown emails (and login takes the same time). | `api/auth.py` |
| Stolen sign-in token | Access tokens last 15 minutes. The refresh token is in an **HttpOnly** cookie (JavaScript can't read it), only sent to `/api/v1/auth`, rotated on every use; reusing an old one signs the user out everywhere. | `config.py`, `auth/__init__.py` |
| Cross-site requests (CSRF) | The refresh cookie also needs the `X-CSRF-TOKEN` header; cookies are `SameSite=Lax` and `Secure` in production. | `config.py` |
| Old reset links | A reset link works once (it stops when the password changes) and for 1 hour. A reset signs out every device. | `auth/tokens.py` |
| Students doing admin things | `admin_required` checks the role **in the database** on every admin route. | `auth/__init__.py` |
| Seeing other people's data | Favorites, saved words, notifications and comments are always looked up with the signed-in user's id. | `favorites.py`, `saved_words.py`, `comments.py` |
| Drafts leaking | Public pages and calendar files only show `published` records of published schools. | `catalog/`, `calendar.py` |
| Database attacks (SQL injection) | All queries go through SQLAlchemy with parameters; no SQL is built from user text. | everywhere |
| Script injection (XSS) | React escapes all text; the code never uses `dangerouslySetInnerHTML`. Links must be `http(s)://` (admin form and CSV import). A **Content-Security-Policy** only allows scripts from our own site. | `schemas/admin.py`, `frontend/vercel.json` |
| Our site shown inside another site (clickjacking) | `X-Frame-Options: DENY` and `frame-ancestors 'none'`. | `vercel.json`, `app/__init__.py` |
| Personal data in caches | Sign-in, "me", admin and calendar answers send `Cache-Control: no-store`. | `app/__init__.py` |
| Big or broken uploads | CSV: at most 5 MB and 5,000 rows; every row is checked before anything is saved. | `imports/` |
| Daily job addresses | Need the `JOB_SECRET` header (compared in constant time); without it they answer 404. | `api/notifications.py` |
| Weak production settings | The API refuses to start with a short `SECRET_KEY`, no HTTPS website address, or missing keys. | `config.py` (`ProductionConfig.check`) |
| Leaked secrets | `.env` files are ignored by git; secrets live only in `.env`, Render and GitHub settings. Git history was checked: no keys. | `.gitignore` |
| Packages with known holes | `pnpm audit`: none in the website's packages (1 low one in a development tool). Dependabot checks every week. | `.github/dependabot.yml` |
| School photos | Loaded from the schools' sites with `referrerPolicy="no-referrer"`, so they don't learn which page the visitor was on. | `SchoolDetailPage.tsx` |
| Losing data (mistake, bug) | Neon can undo the last 6 hours; take a Neon snapshot before risky steps. School data is in git and can be imported again. | `docs/BACKUP.md` |

## Browser headers

Website (Vercel, `frontend/vercel.json`):

- `Content-Security-Policy`: scripts, styles, fonts and API calls only from our own address; images also from `https:` (school photos). Not sent on `/api/...`.
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (no camera, microphone, location or payment).
- HTTPS and `Strict-Transport-Security` are added by Vercel and Render themselves.

**Adding something from another site** (a font, analytics, a map)? Add its address to the right part of the policy in `vercel.json`, or the browser will block it. Check the browser console for "Refused to load …".

## If something goes wrong

- **A secret leaked** (pasted in chat, committed, shown in a screenshot): make a new one at the service (Neon, Brevo, Google AI Studio), put it in Render/GitHub settings, delete the old one. For `SECRET_KEY`, changing it signs everybody out.
- **An account was misused**: an admin can disable it on the admin users page. Its tokens stop working at once.
- **A bad comment**: admins hide it from the reports page.
