# School Record Management API Documentation

## Base URL

```
http://localhost:3000/api/v1
```

---

# Authentication

Most endpoints require authentication.

Include the JWT access token in the request header.

```
Authorization: Bearer <your_jwt_token>
```

---

# Authentication Endpoints

## Register User

**POST**

```
/auth/register
```

### Request Body

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123",
  "role": "admin"
}
```

### Success Response

**201 Created**

```json
{
  "success": true,
  "message": "User registered successfully.",
  "data": {
    "id": "uuid",
    "name": "John Doe",
    "email": "john@example.com",
    "role": "admin"
  }
}
```

---

## Login

**POST**

```
/auth/login
```

### Request Body

```json
{
  "email": "john@example.com",
  "password": "password123"
}
```

### Success Response

```json
{
  "success": true,
  "message": "Login successful.",
  "token": "<jwt_token>"
}
```

---

# Student Endpoints

## Create Student

**POST**

```
/students
```

**Authorization**

Admin

### Request Body

```json
{
  "firstName": "Gabriel",
  "lastName": "Osondu",
  "gender": "Male",
  "dateOfBirth": "2005-04-16",
  "admissionNumber": "ST001",
  "classId": "class_uuid",
  "email": "student@example.com"
}
```

### Success Response

```json
{
  "success": true,
  "message": "Student created successfully.",
  "data": {}
}
```

---

## Get All Students

**GET**

```
/students
```

Returns all students.

---

## Get Student By ID

**GET**

```
/students/:id
```

Returns one student.

---

## Update Student

**PUT**

```
/students/:id
```

Update any student information.

---

## Delete Student

**DELETE**

```
/students/:id
```

Deletes a student.

---

## Search Students

**GET**

```
/students/search?keyword=Gabriel
```

Returns matching students.

---

## Get Students By Class

**GET**

```
/students/class/:classId
```

Returns students belonging to a class.

---

# Teacher Endpoints

## Create Teacher

**POST**

```
/teachers
```

### Request Body

```json
{
  "userId": "user_uuid",
  "staffId": "T001",
  "department": "Science",
  "phone": "677000000",
  "qualification": "B.Sc"
}
```

---

## Get All Teachers

**GET**

```
/teachers
```

Supports pagination.

Example:

```
/teachers?page=1&limit=10
```

---

## Get Teacher

**GET**

```
/teachers/:id
```

---

## Update Teacher

**PUT**

```
/teachers/:id
```

---

## Delete Teacher

**DELETE**

```
/teachers/:id
```

---

# Class Endpoints

## Create Class

**POST**

```
/classes
```

### Request Body

```json
{
  "className": "Form 5",
  "classLevel": "Secondary"
}
```

---

## Get All Classes

**GET**

```
/classes
```

---

## Get Class By ID

**GET**

```
/classes/:id
```

---

## Update Class

**PUT**

```
/classes/:id
```

---

## Delete Class

**DELETE**

```
/classes/:id
```

---

## View Students In Class

**GET**

```
/classes/:id/students
```

---

# Subject Endpoints

## Create Subject

**POST**

```
/subjects
```

### Request Body

```json
{
  "subjectName": "Mathematics",
  "subjectCode": "MTH101"
}
```

---

## Get All Subjects

**GET**

```
/subjects
```

---

## Get Subject

**GET**

```
/subjects/:id
```

---

## Update Subject

**PUT**

```
/subjects/:id
```

---

## Delete Subject

**DELETE**

```
/subjects/:id
```

---

## Assign Teacher

**PATCH**

```
/subjects/:id/assign-teacher
```

### Request Body

```json
{
  "teacherId": "teacher_uuid"
}
```

---

# Attendance Endpoints

> **Teachers** can only use attendance for classes where they have a teaching assignment (any subject). Other classes return 403; `GET /attendance` without `classId` returns only their own classes' records. Admins are not restricted. `DELETE` is admin only.

## Mark Attendance

**POST**

```
/attendance
```

### Request Body

```json
{
  "studentId": "student_uuid",
  "date": "2026-08-06",
  "status": "Present"
}
```

Status values:

* Present
* Absent
* Late

---

## Get All Attendance

**GET**

```
/attendance
```

---

## Get Attendance By ID

**GET**

```
/attendance/:id
```

---

## Get Attendance History

**GET**

```
/attendance/student/:studentId
```

---

## Update Attendance

**PUT**

```
/attendance/:id
```

---

## Delete Attendance

**DELETE**

```
/attendance/:id
```

---

# Result Endpoints

## Record Result

**POST**

```
/results
```

### Request Body

```json
{
  "studentId": "student_uuid",
  "subjectId": "subject_uuid",
  "score": 82
}
```

---

## Get Result

**GET**

```
/results/:id
```

---

## Update Result

**PUT**

```
/results/:id
```

### Request Body

```json
{
  "score": 90
}
```

---

## Delete Result

**DELETE**

```
/results/:id
```

---

## Student Transcript

**GET**

```
/results/transcript/:studentId
```

Returns every result for the student.

---

## Generate Report Card

**GET**

```
/results/report-card/:studentId
```

Returns the student's report card.

---

# Common HTTP Status Codes

| Code | Meaning               |
| ---- | --------------------- |
| 200  | Success               |
| 201  | Resource Created      |
| 400  | Bad Request           |
| 401  | Unauthorized          |
| 403  | Forbidden             |
| 404  | Resource Not Found    |
| 409  | Conflict              |
| 422  | Validation Error      |
| 500  | Internal Server Error |

---

# Error Response Format

```json
{
  "success": false,
  "message": "Student not found."
}
```

Validation errors:

```json
{
  "success": false,
  "errors": [
    {
      "path": "email",
      "msg": "Invalid email address."
    }
  ]
}
```

---

# Roles and Permissions

| Endpoint       | Admin |  Teacher |
| -------------- | :---: | :------: |
| Register/Login |   ✓   |     ✓    |
| Students       |   ✓   | ✓ (View) |
| Teachers       |   ✓   | ✓ (View) |
| Classes        |   ✓   | ✓ (View) |
| Subjects       |   ✓   | ✓ (View) |
| Attendance     |   ✓   |     ✓    |
| Results        |   ✓   |     ✓    |

---

# Notes

* All UUID parameters must be valid UUIDs.
* Protected routes require a valid JWT.
* Input validation is handled using **express-validator**.
* Passwords are securely hashed using **bcryptjs**.
* Authentication is implemented using **JSON Web Tokens (JWT)**.
* Email notifications are sent using **Nodemailer** when configured.

---

# Teaching Assignments (teacher - subject - class)

A teacher can teach several subjects in different classes. One row links one teacher, one subject and one class. Several teachers may teach the same subject in the same class (co-teaching).

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/api/v1/assignments` | Admin | Give a teacher a subject in one or more classes. Body: `{ teacherId, subjectId, classIds: [..] }`. Repeating a class already assigned to the same teacher is ignored. |
| GET | `/api/v1/assignments` | Admin | List assignments (filters `teacherId`, `subjectId`, `classId`). Each row includes `teacher`, `subject` and `class`. |
| DELETE | `/api/v1/assignments/:id` | Admin | Remove one assignment. |
| GET | `/api/v1/teachers/me/assignments` | Teacher | The logged-in teacher's own subjects and classes. |
| POST | `/api/v1/teachers/with-account` | Admin | Create a teacher AND their login in one step (optional `assignments: [{ subjectId, classIds }]`). The generated password is returned once as `data.account.temporaryPassword`. |

Notes:

* Deleting a class or a subject removes its assignments.
* Deleting a teacher removes the teacher profile, their assignments and their login.
* Classes are created by an admin with `POST /api/v1/classes` (admin Classes page).

---

# Results: marks entry, class results and report cards

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/api/v1/results/sheet?classId=&subjectId=&term=&session=` | Admin, assigned Teacher | Marks-entry sheet: every student of the class with their result for the subject (`result` is `null` until a mark is entered). |
| POST | `/api/v1/results/bulk` | Admin, assigned Teacher | Save up to 200 marks for one subject and class in one transaction: `{ classId, subjectId, term, session, records: [{ studentId, caScore, examScore }] }`. Returns `{ created, updated, unchanged }`. A student outside the class returns 400 and nothing is saved. |
| GET | `/api/v1/results/class-summary?classId=&term=&session=` | Admin | One row per student with a total and grade per subject, the overall total, the average and the position (equal averages share a position). |
| POST / PUT | `/api/v1/results`, `/api/v1/results/:id` | Admin, assigned Teacher | Single result create / update. |
| GET | `/api/v1/results/report-card/:studentId/:term/:session` | Admin, Teacher, own Student | Report card. `?notify=true` emails it and returns 400 when the student has no email. |
| GET | `/api/v1/results/remarks?classId&term&session` | Admin, Teacher of that class | Every student of the class with `teacherRemark` and `principalRemark` (empty text when none). |
| PUT | `/api/v1/results/remarks` | Admin, Teacher of that class | Body `{ classId, term, session, records: [{ studentId, teacherRemark?, principalRemark? }] }`, up to 200 students, 500 characters per remark. A missing field is not changed, an empty text clears it. Teachers may only send `teacherRemark` (403 otherwise). Returns `{ saved }`. |

Notes:

* A **teacher** may only enter, change or read marks for a subject in a class they are assigned to (see Teaching Assignments); otherwise `403`.
* Total, grade and remark are always calculated by the server (CA out of 40, exam out of 60).
* `term` is `First Term`, `Second Term` or `Third Term`; `session` is `YYYY/YYYY`.

# Student email is optional

`email` can be left out (or blank) when creating a student. It is unique per school when present. A login needs an email: `POST /students/with-account` requires one, and `POST /students/:id/create-account` accepts an optional `email` for a student that has none (it is saved on the student).



# Grading schemes, class subjects and marks (per-assessment)

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/api/v1/grading/scheme` | Admin, Teacher | The school's scheme with its assessments; `data` is `null` until set up. |
| PUT | `/api/v1/grading/scheme` | Admin | Create or replace the scheme: `{ name, combineMethod: "average"|"sum", overallMax, passMark, subjectPassMark, honourRollMin?, subjectBands: [{minPercent,label}], subjectBandRules?: [{ minCoefficient?, maxCoefficient?, bands: [{minPercent,label}] }], overallBands: [...], assessments: [{ key, label, maxScore, term?, order? }] }`. One band must start at 0 (in `subjectBands`, in every rule and in `overallBands`). `subjectBandRules` gives different subject remark bands for some coefficients: the first rule whose coefficient range contains the subject's coefficient is used, otherwise `subjectBands`. An assessment with saved marks cannot be removed or lowered below a saved mark (409). |
| GET | `/api/v1/grading/presets` | Admin | `frankvic` (SEQ1-SEQ6 /20, averaged, times the coefficient; subject remarks as on the school's card: CVWA from 80% at coefficient 4 and above, from 90% at coefficient 3 or less) and `ca_exam` (CA /40 + Exam /60). |
| POST | `/api/v1/grading/scheme/preset` | Admin | `{ preset }` replaces the scheme with a preset. |
| GET | `/api/v1/classes/:id/subjects` | Admin, Teacher | Every subject with `included`, `coefficient`, `groupName`, `order` for this class. |
| PUT | `/api/v1/classes/:id/subjects` | Admin | `{ subjects: [{ subjectId, coefficient, groupName?, order? }] }` replaces the class's list. |
| POST | `/api/v1/classes/:id/subjects/copy` | Admin | `{ fromClassId }` copies another class's list. |
| GET | `/api/v1/marks/sheet?classId&subjectId&term&session` | Admin, assigned Teacher | Students with `scores` per assessment key and the calculated `average`, `total`, `percent`, `remark`, `passed`, `rank`. |
| POST | `/api/v1/marks/bulk` | Admin, assigned Teacher | `{ classId, subjectId, term, session, records: [{ studentId, scores: { SEQ1: 14, SEQ2: null } }] }`, 1-200 records, all or nothing. A number saves, `null` clears. Returns `{ created, updated, unchanged, cleared }`. |
| GET | `/api/v1/marks/class-summary?classId&term&session` | Admin | Full term calculation for the class (see CHANGES.md). Before the class's subject list is set up, every subject with marks counts once (`configured: false`). |

### Report-card data (grading scheme)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/v1/report-data/:studentId/:term/:session` | Admin, Teacher, Student (own card only) | Everything a report card shows for one student, calculated from the grading scheme: `school`, `term`, `student`, `scheme` (assessments and bands for the legend), `subjects` and `groups` (scores per assessment key, `average`, `coefficient`, `total`, `maxTotal`, `percent`, `remark`, `passed`, `rank`, `rankedStudents`, `teachers`), `summary` (`grandTotal`, `maxTotal`, `average`, `position`, `positionOrdinal`, `classSize`, `passedSubjects`, `passed`, `appreciation`, `honourRoll`, `workHardIn`), `profile`, `remarks`, `discipline` (all `null` for now); `term.issuedAt`, `term.issuedOn` and `term.resumesOn` come from `/term-details`. A student with no marks gets `summary.hasResults: false`. 409 without a grading scheme. |
| GET | `/api/v1/report-data/class?classId&term&session` | Admin | `{ class, term, session, configured, classSize, cards: [...] }`, one card per student ordered by position (students without marks last). |
| GET | `/api/v1/term-details?term&session` | Admin, Teacher | The details printed on every report card of the term: `{ term, session, issuedAt, issuedOn, resumesOn }` (nulls when nothing is saved; dates `YYYY-MM-DD`). |
| PUT | `/api/v1/term-details` | Admin | Body `{ term, session, issuedAt?, issuedOn?, resumesOn? }`. A field left out is unchanged; `null` or `""` clears it. `issuedAt` max 100 characters. The values appear in `term.issuedAt`, `term.issuedOn`, `term.resumesOn` of `/report-data` for every card of that term and session. Without `issuedOn` the cards show the current date. |

Notes:

* `average` is the average of the assessments (each scaled to `overallMax`) for the `average` method, or their sum for `sum`. `total` is that times the coefficient.
* A subject with no scores for a student is left out of that student's totals and coefficient sum; it is not a zero.

## Report card templates (Excel import)

* `POST /templates?fileName=card.xlsx[&name=][&sheetName=]` (admin): body = the Excel file (`application/octet-stream`, max 5 MB). Returns the template with `layout`, `warnings`, `notes`, `report` and `images` (`{ref, assetId}`); it is not active yet.
* `POST /templates/inspect?fileName=`: lists the sheets of a file without saving (`suggested: true` marks the likely card sheet).
* `GET /templates`, `GET /templates/:id`, `PUT /templates/:id {name}`, `DELETE /templates/:id`, `GET /templates/:id/sheets`, `POST /templates/:id/reimport {sheetName}`, `POST /templates/:id/activate`, `POST /templates/deactivate`.
* `GET /templates/active` (admin, teacher, student): the template report cards use, or `null`.
* `POST /assets?kind=logo|crest|signature|stamp|other` (admin, body = image, max 2 MB), `GET /assets`, `GET /assets/:id/content`, `DELETE /assets/:id`. A layout shows pictures through the fields `images.logo`, `images.crest`, `images.signature`, `images.stamp` and, for pictures that came with a template, `images.img1`, `images.img2` ...; the frontend fetches them with the login token and passes object URLs in `images`.

* `PUT /templates/:id/layout` (admin): body `{ layout }`. Saves the layout after editing it in the card designer; 400 with the reasons when it is malformed; sets `report.edited`. `POST /templates/:id/reimport` replaces it by the Excel version again.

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
