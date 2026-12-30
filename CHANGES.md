## Ready-made card templates

`PUT /school` accepts `cardDesign` (new column `schools.cardDesign`, added at startup).

## School overview

`GET /analysis/school?term&session` (admin): pass and fail rates of every class and subject. No schema change.

## Subject analysis

`GET /analysis/subjects?classId&term&session`: per-subject performance of a class (admin, or its class master). No schema change.

# Card designer: edit an imported report card (step 5 of template-driven report cards)

* New endpoint `PUT /templates/:id/layout` (admin; body `{ layout }`): saves a layout edited in the new frontend card designer. The shape is checked on the server (version 1, block and item kinds, picture fields `images.<ref>`, text length, at most 60 blocks, 1.5 MB); the template is marked `report.edited = true`. Importing the sheet again restores the Excel version and clears the mark.
* `app.js`: the global JSON body limit is now 2 MB (the default 100 KB is too small for a layout).
* The importer marks a formula cell it could not place with `unmapped: "<Excel address>"`; the designer lists these ("Needs a field"). The engine ignores the key.
* Tests: 1 new importer unit test (8 in all) and 1 new integration check (10 in all: edit, validation, roles, another school, a layout over 100 KB, re-import restores).


# Excel report-card importer (step 4 of template-driven report cards)

* An admin uploads the school's own report card as an Excel file (`.xlsx` or `.xlsm`, max 5 MB). The file is only a blueprint: it is read once, its layout (cells, merges, widths, heights, fonts, colours, borders), its floating text boxes, lines and pictures are copied into a **layout JSON** (the shape the frontend's layout engine draws), and every card is then drawn by PandaEdu with real data. Formulas and macros are never run; a formula only hints which field a cell stands for.
* New dependencies: `exceljs`, `jszip`, `fast-xml-parser` (run `npm install`). New tables `report_templates` and `school_assets` (created by the startup `sync`, no script).
* Endpoints: `GET/POST /templates`, `POST /templates/inspect`, `GET /templates/active` (admin, teacher, student), `POST /templates/deactivate`, `GET/PUT/DELETE /templates/:id`, `GET /templates/:id/sheets`, `POST /templates/:id/reimport`, `POST /templates/:id/activate`; `GET/POST /assets`, `GET /assets/:id/content`, `DELETE /assets/:id`. Files are sent as the raw request body (`Content-Type: application/octet-stream`, `?fileName=`), not multipart. Only PNG, JPEG, GIF, WebP pictures (max 2 MB, type read from the bytes, SVG refused).
* What the importer recognises: label/value pairs (FULL NAMES, CLASS, Sex, Date of Birth, Reg. No, Academic Year, Class Size, Total Marks, Average, Position, % Passed, Class Average, Highest/Lowest Average, School Resumes on, discipline lines ...), the subject table (Subjects, Teacher, SEQ columns, AV, Coef, Total, Rank, Remarks; group heading rows; group and grand TOTAL rows), stand-alone formulas (PASSED/FAILED, appreciation, passed in x/y, honour roll, work hard in), and typed texts such as "FIRST TERM ...", "2023/2024", "Done in Mutengene, the ...". Typed sample names, subjects, marks and teachers are replaced by fields. Unrecognised formula cells print blank and are listed as warnings.
* Text boxes, lines and pictures that float over empty rows (the header of most Excel cards) become `canvas` blocks. Legends (CVWA 80-100% ...) stay as typed in the Excel file.
* Tests: `tests/importer.test.js` (7 unit tests, workbook built in memory) and `tests/templates.integration.test.js` (9 checks against a running API; set `CARD_FILE` to use a real card).


# Term details printed on every report card (place issued, date issued, school resumes on)

* New table `term_details` (one row per school, term and session; created by the startup `sync`, no script, no new dependency). New endpoints: `GET /term-details?term&session` (admin, teacher) and `PUT /term-details` (admin; body `{ term, session, issuedAt?, issuedOn?, resumesOn? }`; dates are `YYYY-MM-DD`; a field that is left out is unchanged, `null` or an empty text clears it; `issuedAt` at most 100 characters).
* `GET /report-data/...` (single card and class batch) now fills `term.issuedAt`, `term.issuedOn` and `term.resumesOn` from it, so one entry reaches every card of the term. Without a saved issue date `term.issuedOn` is still today's date; `issuedAt` and `resumesOn` stay `null`.
* The old `GET /results/report-card/...` is unchanged.
* Tests: 1 new unit test in `tests/reportData.test.js` (6 in all) and `tests/termDetail.integration.test.js` (6 checks: nulls, save and read back, effect on single card, student's own card and class batch, partial update and clearing, validation and roles, another school isolated).

# Report-card data from the grading scheme (step 2 of template-driven report cards)

* New endpoints, read only, no schema change, no script, no new dependency: `GET /report-data/:studentId/:term/:session` (admin, teacher, and a student for their own card only) and `GET /report-data/class?classId&term&session` (admin; one card per student, ordered by position, students without marks last, for a batch print). 409 when the school has no grading scheme (or the student has no class), 404 for another school's student or class.
* Each card holds everything a report-card layout shows, all calculated on the server by the existing grading engine: `school` (name, address, phone, email), `term`, `student` (full name, gender, date of birth, admission number, class), `scheme` (assessments, pass marks and the bands, for the legend), `subjects` and the same subjects under `groups` (scores per assessment key, average, coefficient, total, max total, percent, remark, passed, subject rank, number ranked, teachers with all co-teachers), group totals, `summary` (grand total, max total of the class, average, position and its ordinal, passed subjects, passed/failed, appreciation, honour roll, the "work hard in" list), `profile` (class average, highest, lowest, % passed), `remarks` (teacher and principal) and `discipline`.
* A subject the student has no mark in is listed with `hasMarks: false` and empty figures and is left out of the average. A student with no marks at all gets `summary.hasResults: false` and empty figures (200, not 404).
* Not in the data model yet, so they are `null` on every card: discipline (punishment, absences, lateness, suspension, dismissal), roll number, repeater, school motto, "school resumes on", "issued at". `term.issuedOn` is today's date.
* The old `GET /results/report-card/...` and transcript are unchanged and still read the old `results` table.
* Tests: `tests/reportData.test.js` (5 unit tests, no database) and `tests/reportData.integration.test.js` (7 checks against a running API on an empty test database; see the file header).

# Grading: subject remarks that depend on the coefficient (checked against the real Frankvic card)

* The three term sheets of `Report_Card_Template_1_2026` compute each subject remark from the subject TOTAL with thresholds fixed per coefficient: coefficient 5 uses 80/70/60/50 (CVWA/CWA/CA/CAA out of 100), coefficient 3 uses 54/42/36/30 (out of 60) and coefficient 2 uses 36/28/24/20 (out of 40). As percentages only CVWA differs: 80% at coefficient 5, 90% at coefficient 3 and 2. The legend printed on the card says 80% for everyone.
* New field `subjectBandRules` on the grading scheme (`PUT /grading/scheme`): `[{ minCoefficient?, maxCoefficient?, bands: [{ minPercent, label }] }]`. The first rule whose coefficient range contains the subject's coefficient decides the remark; without a match `subjectBands` is used. The startup `sync` adds the column (default `[]`, so existing schemes behave as before).
* The `frankvic` preset now reproduces the card: `subjectBands` 80/70/60/50, plus one rule for coefficient 3 or less with CVWA at 90. To follow the printed legend instead, save the scheme with `subjectBandRules: []`. Coefficient 4 and 1 do not occur on the sheet (4 uses the 80% bands).
* The 1st-term sheet has an error that is NOT copied: COMMERCE (coefficient 3) uses the coefficient 2 thresholds, so a total of 31.5 shows CWA where the other coefficient 3 rows would show CAA.
* Tests: 3 new unit tests (`tests/gradingEngine.test.js`, 18 in all) and 2 new integration tests (19 in all).

# Grading schemes, class coefficients and per-assessment marks (step 1 of template-driven report cards)

* New tables (created by the startup `sync`, no script): `grading_schemes` (one per school), `assessments` (SEQ1, SEQ2 ... with a maximum and an optional term), `class_subjects` (coefficient, group and order of a subject in one class) and `marks` (one score per student, subject, assessment, term and session). The existing `results` table and `/results/*` endpoints are NOT changed.
* `GET/PUT /grading/scheme`, `GET /grading/presets`, `POST /grading/scheme/preset` (presets `frankvic`: SEQ1-SEQ6 each /20, averaged then times the coefficient; `ca_exam`: CA /40 + Exam /60). An assessment with saved marks cannot be removed (409).
* `GET/PUT /classes/:id/subjects`, `POST /classes/:id/subjects/copy`: coefficient, group (ARTS, SCIENCE, OTHER ...) and order per class.
* `GET /marks/sheet`, `POST /marks/bulk` (all or nothing; null clears a score; a missing score is never counted as 0), `GET /marks/class-summary` (admin): subject average, total, remark and rank, group totals, grand total, average, position, passed subjects, appreciation, honour roll and class profile. Teachers are limited to their assigned subjects and classes.
* All arithmetic is in `src/utils/gradingEngine.js` (pure, unit tested: `npm test`). `tests/grading.integration.test.js` runs against a running API on an empty test database (see the file header).

# Report card extras: position, class size, remarks, transcript

* `GET /results/report-card/:studentId/:term/:session` now also returns the student's gender, date of birth and class, the school (name, address, phone), the teachers of each subject, `rank` in every subject, `total`, `maxTotal`, `averageGrade`, `averageRemark`, `passed`, `passedSubjects`, `passMark` (40), `gradingScale`, `classSize`, `position` (equal averages share a position), `classProfile` (class average, highest, lowest, % passed) and the saved `teacherRemark` and `principalRemark`. Existing fields are unchanged.
* New table `report_remarks` (one row per student, term and session), created by the startup `sync`; no script is needed. New endpoints: `GET /results/remarks?classId&term&session` and `PUT /results/remarks` (up to 200 students, all or nothing, 500 characters per remark). Admins write both remarks. A teacher may only write the teacher's remark, only for classes they are assigned to (403 otherwise).
* `GET /results/transcript/:studentId` keeps `results` and adds `school`, student details, `terms` (one entry per session and term with subjects, total, `maxTotal`, average and `passedSubjects`), `overallAverage` and `passMark`.
* Fix: `calculateGrade` no longer crashes on totals between two bands (for example CA 30 + exam 39.5 = 69.5, which used to return a 500). Whole-number totals grade exactly as before.

# Teacher attendance limited to assigned classes

* A teacher may mark, read and correct attendance only for students in classes where they have a teaching assignment (any subject). Admins are unchanged.
* `POST /attendance`, `POST /attendance/bulk`, `GET /attendance/:id`, `GET /attendance/student/:studentId`, `PUT /attendance/:id`: 403 when a student is outside the teacher's classes (404 for unknown students first). A bulk request with one outside student saves nothing.
* `GET /attendance`: 403 for `?classId=` outside the teacher's classes; without `classId` a teacher only receives records of their own classes (empty list when they have no assignments).
* `DELETE /attendance/:id` stays admin only. No schema change, no script, no new dependency.

# Results, co-teaching and optional student email

* Results: `GET /results/sheet`, `POST /results/bulk`, `GET /results/class-summary`. Teachers can only enter or change marks for subjects and classes they are assigned to (this also applies to `POST /results` and `PUT /results/:id`).
* Co-teaching: several teachers may now teach the same subject in the same class. The old unique index is dropped automatically at startup.
* Student `email` is optional (the column becomes nullable on the next startup). Logins still need an email.
* `report-card?notify=true` returns a clear 400 when the student has no email.

# Teaching assignments and teacher accounts

* New table `teaching_assignments` (teacher + subject + class, unique per school class and subject). Created automatically by the startup `sync`; no script is needed.
* New endpoints: `POST/GET /assignments`, `DELETE /assignments/:id`, `GET /teachers/me/assignments`, `POST /teachers/with-account`.
* Deleting a teacher now also deletes their login (a deleted teacher can no longer sign in).
* The welcome email on the old `POST /teachers` no longer blocks the request when the mail server is unreachable.

# Backend step 2: student creation and error handling

Copy the three files over the same paths in the backend repo (keep the folders).

1. `validators/studentValidator.js`: creating a student now requires `classId` (UUID) and `email`, so a missing value returns a clean 400 instead of a raw 500.
2. `services/studentService.js`: deleting a missing student returns 404 (was 500).
3. `middleware/errorHandler.js`: duplicate email/admission number returns 409, and deleting or changing a record that other records depend on (for example a student with attendance) returns a readable 400 instead of 500.

No new packages. Commit, push, let Railway redeploy.

## Class master, discipline and attendance, roll number, repeater

- `PUT /classes/:id/class-master` (admin) `{ teacherId }`, or `null` to remove. `GET /classes` includes `classMasterId` and `classMaster`.
- `GET /conduct/classes`: admin gets every class, a teacher the classes where they are class master.
- `GET /conduct?classId&term&session` and `PUT /conduct` `{ classId, term, session, records: [{ studentId, punishment, absences, lateness, suspension, dismissal }] }` (admin, or the class master). A field left out is unchanged; `null` or `""` clears it and the card prints blank.
- Students have `repeater` (boolean, default false) on create, create-with-account and update.
- Report cards: `student.rollNo` is the last two digits of the admission number (blank if it has none), plus `student.repeater`, `student.classMaster` and `discipline.*`.
- Schema (applied by `sync` at startup): `classes.classMasterId`, `students.repeater`, new table `student_conduct`.

## Student sign-in closed

Students cannot sign in (403 at login, 401 for an existing session) unless `STUDENT_ACCESS=open` is set on the server; set `VITE_STUDENT_ACCESS=open` on the frontend to show the student login options again. Integration tests that sign students in need `STUDENT_ACCESS=open`.

## Student records

`PUT /students/:id` is now admin only (teachers could edit any student before). Teachers can still read students.

## Transcripts from the grading scheme

`GET /results/transcript/:studentId` returns terms with `system: "scheme"` (from sequence marks, with coefficients and position) or `"ca_exam"`, plus `overallAverage` and `overallOutOf` (null when the two are mixed). Marks now record `classId` (new nullable column); older marks are stamped with the old class when a student changes class.

## End-of-year promotion

`GET/POST/DELETE /promotions` (admin). Each promoted or repeating student gets a `class_history` row (new table) for the year that ended. Report cards, mark sheets, class results, remarks and discipline for that year read it. Repeaters get `repeater = true`, promoted students `false`. A class referred to by history cannot be deleted.

## Annual results

Third term report data carries `annual` (term averages and positions, annual average, position, `decision` PASSED / FAILED; the annual average uses the terms available) and the annual class profile. `PUT /conduct` accepts `promotionGranted` for the third term (new column). `GET /promotions` returns a suggestion per student. Transcripts list annual averages.

## Sign-in limit and hardening

`POST /auth/login` answers 429 for 15 minutes after 10 wrong passwords for an email from one address, or 30 from anywhere. Optional `TRUST_PROXY` (number of proxies). Unexpected server errors no longer return their details. Unused packages `mongoose`, `bcryptjs` and `morgan` removed.

## School profile

`GET /school` (admin, teacher) and `PUT /school` (admin): motto, address, phone, email. New column `schools.motto`; report data includes `school.motto`.

- Fail rate added to subject analysis. Uploaded card designs: Roll No and Class master are now filled per student.
