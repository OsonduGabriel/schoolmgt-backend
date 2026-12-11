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
