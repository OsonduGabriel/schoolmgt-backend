# PandaEdu API

Backend of PandaEdu, a school record system for several schools at once: students, teachers, classes, subjects, attendance, marks and printed report cards. Each school sees only its own data.

Node.js 20+ (ES modules), Express 5, Sequelize, PostgreSQL, JWT. The web app is in the `schoolmgt-frontend` repository.

## Who can do what

| Role | Can |
|---|---|
| Super admin | Create, suspend and delete schools; manage their admins |
| School admin | Everything inside one school |
| Teacher | Enter marks, remarks and attendance for assigned classes; discipline and term attendance where they are class master |
| Student | Sign-in is closed for now (see `STUDENT_ACCESS`) |

There is no public registration. The super admin creates schools and their admins; admins create teachers.

## Run it locally

1. Create an empty PostgreSQL database.
2. `npm install`
3. Copy `.env.example` to `.env` and fill it in.
4. `npm run dev` (or `npm start`). Tables are created and updated at startup.
5. Create the first super admin, once (PowerShell):

```powershell
$env:SUPER_ADMIN_EMAIL="you@example.com"
$env:SUPER_ADMIN_PASSWORD="at-least-12-characters"
node scripts/createSuperAdmin.js
```

The API is at `http://localhost:3000/api/v1`; interactive docs are at `http://localhost:3000/api-docs`.

## Environment variables

| Name | Purpose |
|---|---|
| `DATABASE_URL` | Database connection string. Used instead of the `DB_*` values when set |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Database connection, for local use |
| `JWT_SECRET` | Long random text that signs logins |
| `JWT_EXPIRES_IN` | Login lifetime, e.g. `7d` |
| `PORT` | Defaults to 3000 |
| `NODE_ENV` | `production` on the server |
| `TRUST_PROXY` | Optional: number of proxies in front of the server, so the sign-in limit sees visitors' addresses |
| `CORS_ORIGINS` | Comma-separated web app addresses, no trailing slash |
| `STUDENT_ACCESS` | `open` lets students sign in. Anything else keeps them out |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM` | Email (see Known limits) |

## Deploy on Render

Pushing to `main` deploys. Build command `npm install`, start command `npm start`, `NODE_VERSION=20`. Use the database's **Internal** URL as `DATABASE_URL`.

## Back up the database

Render's free PostgreSQL has no backups and expires 30 days after it is created; it is deleted 14 days later unless upgraded. Check your plan before entering real data.

1. Install the PostgreSQL command line tools (same major version as the database, or newer).
2. In the Render dashboard, copy the database's **External Database URL**.
3. In PowerShell, in this folder:

```powershell
$env:DATABASE_URL="<external database url>"
# only if pg_dump is not on your PATH; change 16 to your installed version
$env:PG_DUMP="C:\Program Files\PostgreSQL\16\bin\pg_dump.exe"
npm run backup
```

The file is saved in `backups/`, which git ignores. It holds student data and password hashes, so keep it private and store a copy away from your computer.

To restore into a **new, empty** database:

```powershell
pg_restore --no-owner --no-privileges -d "<url of the empty database>" backups\<file>.dump
```

Then set the web service's `DATABASE_URL` to the new database and redeploy.

## Main endpoints (under `/api/v1`)

| Path | What it covers |
|---|---|
| `/auth` | `POST /login`, `PUT /password` |
| `/super/schools` | Schools and their admins (super admin) |
| `/users` | School users, password reset |
| `/classes` | Classes, class subjects and coefficients, `PUT /:id/class-master` |
| `/subjects`, `/teachers`, `/assignments` | Subjects, teachers, who teaches what where |
| `/students` | Student records, including `repeater` |
| `/attendance` | Daily register |
| `/school` | The school's own motto, address, telephone and email |
| `/promotions` | End-of-year promotion and its undo |
| `/conduct` | Term attendance and discipline for report cards |
| `/grading`, `/marks` | Grading scheme (sequences, bands) and marks |
| `/results` | Older CA + Exam marks, remarks, transcripts |
| `/report-data`, `/term-details` | Report card data and term dates |
| `/templates`, `/assets` | Excel card designs and school pictures |

Request details are in `/api-docs` and `src/docs/API Documentation.md`. `CHANGES.md` records what changed.

## Project layout

```text
app.js
scripts/      super admin, backup, one-off migrations
src/
  routes/ validators/ controllers/ services/ models/
  importer/   reads an Excel report card into a layout
  utils/      grading rules, report data, tenant context
  swagger/    docs/
tests/
```

Every school-owned model must import `models/tenantGuard.js`, have a `schoolId` column and be listed in `models/index.js`. The guard limits queries to the caller's school; services must still check that ids sent by the client exist in that school.

## Tests

`npm test` runs the unit tests; tests needing a running API are skipped. To include them, use a **throwaway** database, start the API, create a super admin, then run with these set:

```powershell
$env:API_URL="http://localhost:3000/api/v1"
$env:SUPER_EMAIL="you@example.com"
$env:SUPER_PASSWORD="that-password"
$env:STUDENT_ACCESS="open"   # also set it for the API
node --test --test-concurrency=1
```

To check that students are kept out, run `tests/studentAccess.integration.test.js` with `STUDENT_ACCESS` unset for both.

## Sign-in limit

After 10 wrong passwords for an email from one address (30 from anywhere) sign-in for it pauses for 15 minutes. Restarting the service clears the counts.

## Known limits

- Render's free web services block the usual email ports (25, 465, 587), so email does not send from a free instance.
- The free web service sleeps when idle, so the first request is slow.
- The schema is updated by `sequelize.sync` at startup; there are no migration files yet.
- Past results keep the class of that year once it has been closed with **Promotion**. Subject lists, coefficients and teacher names are the current ones, so print a year's report cards before changing them. Moving a student by editing their record does not record the old year.

## Authors

Osondu Gabriel (owner and maintainer) and Sanni (teachers, classes, subjects and results).
