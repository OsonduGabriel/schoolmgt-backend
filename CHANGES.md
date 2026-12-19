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
