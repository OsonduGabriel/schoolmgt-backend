// Integration checks for GET /report-data. Needs a running API on an EMPTY test database:
//
//   API_URL=http://localhost:3000/api/v1 SUPER_EMAIL=... SUPER_PASSWORD=... node --test tests/reportData.integration.test.js
//
// Without API_URL every test is skipped.
import test from "node:test";
import assert from "node:assert/strict";

const API = process.env.API_URL;
const skip = !API;
const run = (Date.now() + 7).toString(36);
const TERM = "First Term";
const SESSION = "2026/2027";
const enc = encodeURIComponent;

async function call(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const login = async (email, password) => (await call("POST", "/auth/login", null, { email, password })).body.data.token;
const ctx = {};
const one = (studentId) => `/report-data/${studentId}/${enc(TERM)}/${enc(SESSION)}`;

test("setup: school, scheme, class subjects, students, marks, remarks", { skip }, async () => {
  const superToken = await login(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  const mkSchool = async (tag) => {
    const r = await call("POST", "/super/schools", superToken, {
      name: `Report School ${tag} ${run}`, code: `R${tag}${run}`.toUpperCase().slice(0, 18), address: "Mutengene", phone: "670000000",
      admin: { firstName: "Ada", lastName: "Admin", email: `admin-${tag}-${run}@rd.test`, password: "AdminPass12345" },
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return login(`admin-${tag}-${run}@rd.test`, "AdminPass12345");
  };
  ctx.admin = await mkSchool("a");
  ctx.otherAdmin = await mkSchool("b");

  ctx.classId = (await call("POST", "/classes", ctx.admin, { name: "Form 1", arm: "A" })).body.data.id;
  ctx.emptyClassId = (await call("POST", "/classes", ctx.admin, { name: "Form 2" })).body.data.id;
  ctx.subjects = {};
  for (const [name, code] of [["English", "ENG"], ["Maths", "MAT"], ["PE", "PE"]]) {
    ctx.subjects[code] = (await call("POST", "/subjects", ctx.admin, { name, code })).body.data.id;
  }
  for (const [email, staff, assignments] of [
    [`t1-${run}@rd.test`, `T1${run}`, [{ subjectId: ctx.subjects.ENG, classIds: [ctx.classId] }]],
    [`t2-${run}@rd.test`, `T2${run}`, [{ subjectId: ctx.subjects.ENG, classIds: [ctx.classId] }]], // co-teacher
  ]) {
    const t = await call("POST", "/teachers/with-account", ctx.admin, { firstName: staff.startsWith("T1") ? "Tom" : "Ann", lastName: "Teach", email, staffId: staff, password: "TeacherPass12345", assignments });
    assert.equal(t.status, 201, JSON.stringify(t.body));
  }
  ctx.teacher = await login(`t1-${run}@rd.test`, "TeacherPass12345");

  ctx.students = {};
  for (const [i, last] of ["Alpha", "Bravo", "Charlie", "Delta"].entries()) {
    const s = await call("POST", "/students/with-account", ctx.admin, {
      firstName: "S", lastName: last, gender: i % 2 ? "Female" : "Male", dateOfBirth: "2012-01-01", admissionNumber: `A${run}${i}`,
      classId: ctx.classId, email: `s${i}-${run}@rd.test`, password: "StudentPass12345",
    });
    assert.equal(s.status, 201, JSON.stringify(s.body));
    ctx.students[last] = s.body.data.student?.id || s.body.data.id;
  }
  ctx.studentAlpha = await login(`s0-${run}@rd.test`, "StudentPass12345");

  // no scheme yet -> 409
  assert.equal((await call("GET", one(ctx.students.Alpha), ctx.admin)).status, 409);
  assert.equal((await call("GET", `/report-data/class?classId=${ctx.classId}&term=${enc(TERM)}&session=${enc(SESSION)}`, ctx.admin)).status, 409);

  assert.equal((await call("POST", "/grading/scheme/preset", ctx.admin, { preset: "frankvic" })).status, 200);
  assert.equal((await call("PUT", `/classes/${ctx.classId}/subjects`, ctx.admin, {
    subjects: [
      { subjectId: ctx.subjects.ENG, coefficient: 5, groupName: "arts" },
      { subjectId: ctx.subjects.MAT, coefficient: 5, groupName: "science" },
      { subjectId: ctx.subjects.PE, coefficient: 2, groupName: "other" },
    ],
  })).status, 200);

  const bulk = async (code, records) => {
    const r = await call("POST", "/marks/bulk", ctx.admin, { classId: ctx.classId, subjectId: ctx.subjects[code], term: TERM, session: SESSION, records });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  };
  const { Alpha: a, Bravo: b, Charlie: c } = ctx.students;
  await bulk("ENG", [{ studentId: a, scores: { SEQ1: 14, SEQ2: 16 } }, { studentId: b, scores: { SEQ1: 14, SEQ2: 14 } }]);
  await bulk("MAT", [{ studentId: a, scores: { SEQ1: 10, SEQ2: 12 } }, { studentId: b, scores: { SEQ1: 14, SEQ2: 14 } }, { studentId: c, scores: { SEQ1: 8, SEQ2: 9 } }]);
  await bulk("PE", [{ studentId: a, scores: { SEQ1: 18, SEQ2: 18 } }, { studentId: b, scores: { SEQ1: 6 } }]);

  const rem = await call("PUT", "/results/remarks", ctx.admin, {
    classId: ctx.classId, term: TERM, session: SESSION,
    records: [{ studentId: a, teacherRemark: "Keep it up", principalRemark: "Well done" }],
  });
  assert.equal(rem.status, 200, JSON.stringify(rem.body));
});

test("one student's data matches the hand calculation", { skip }, async () => {
  const r = await call("GET", one(ctx.students.Alpha), ctx.admin);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const d = r.body.data;
  assert.equal(d.school.name.startsWith("Report School a"), true);
  assert.equal(d.school.address, "Mutengene");
  assert.deepEqual([d.term.name, d.term.session], [TERM, SESSION]);
  assert.deepEqual([d.student.fullName, d.student.className, d.student.gender, d.student.dateOfBirth], ["S Alpha", "Form 1 A", "Male", "2012-01-01"]);
  assert.deepEqual(d.assessments.map((x) => x.key), ["SEQ1", "SEQ2"]);
  assert.deepEqual(d.groups.map((g) => g.name), ["ARTS", "SCIENCE", "OTHER"]);

  const eng = d.subjects.find((s) => s.code === "ENG");
  assert.deepEqual([eng.scores.SEQ1, eng.scores.SEQ2, eng.average, eng.coefficient, eng.total, eng.maxTotal, eng.remark, eng.rank, eng.rankedStudents], [14, 16, 15, 5, 75, 100, "CWA", 1, 2]);
  assert.deepEqual(eng.teachers.sort(), ["Ann Teach", "Tom Teach"]); // both co-teachers
  assert.equal(d.subjects.find((s) => s.code === "PE").remark, "CVWA");
  assert.equal(d.subjects.find((s) => s.code === "MAT").rank, 2);

  assert.deepEqual([d.groups[2].totalCoef, d.groups[2].totalMarks, d.groups[2].average], [2, 36, 18]);
  assert.deepEqual(
    [d.summary.grandTotal, d.summary.maxTotal, d.summary.totalCoef, d.summary.average, d.summary.position, d.summary.positionOrdinal, d.summary.classSize],
    [166, 240, 12, 13.83, 1, "1st", 4]
  );
  assert.deepEqual([d.summary.passedSubjects, d.summary.subjectCount, d.summary.passed, d.summary.appreciation, d.summary.honourRoll], [3, 3, true, "AVERAGE", true]);
  assert.deepEqual(d.summary.workHardIn, []);
  assert.deepEqual(d.profile, { studentsWithResults: 3, average: 11.67, highest: 13.83, lowest: 8.5, percentPassed: 66.67 });
  assert.deepEqual([d.remarks.teacher, d.remarks.principal], ["Keep it up", "Well done"]);
  assert.equal(d.scheme.overallBands.length, 7);
  assert.equal(d.discipline.absences, null);
});

test("missing marks: left out of the average; no marks at all: hasResults false", { skip }, async () => {
  const b = (await call("GET", one(ctx.students.Bravo), ctx.admin)).body.data;
  assert.deepEqual(b.summary.workHardIn, ["PE"]);
  assert.equal(b.summary.position, 2);     // 12.67 behind Alpha's 13.83
  assert.deepEqual([b.remarks.teacher, b.remarks.principal], [null, null]);
  const c = (await call("GET", one(ctx.students.Charlie), ctx.admin)).body.data;
  assert.deepEqual([c.summary.subjectCount, c.summary.totalCoef, c.summary.average, c.summary.passed, c.summary.position], [1, 5, 8.5, false, 3]);
  assert.equal(c.subjects.find((s) => s.code === "ENG").total, null);
  const d = await call("GET", one(ctx.students.Delta), ctx.admin);
  assert.equal(d.status, 200);
  assert.deepEqual([d.body.data.summary.hasResults, d.body.data.summary.position, d.body.data.summary.grandTotal], [false, null, null]);
});

test("second term uses SEQ3 and SEQ4, empty", { skip }, async () => {
  const r = await call("GET", `/report-data/${ctx.students.Alpha}/${enc("Second Term")}/${enc(SESSION)}`, ctx.admin);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.assessments.map((x) => x.key), ["SEQ3", "SEQ4"]);
  assert.equal(r.body.data.summary.hasResults, false);
});

test("who may read it", { skip }, async () => {
  assert.equal((await call("GET", one(ctx.students.Alpha), ctx.teacher)).status, 200);
  assert.equal((await call("GET", one(ctx.students.Alpha), ctx.studentAlpha)).status, 200);          // own card
  assert.equal((await call("GET", one(ctx.students.Bravo), ctx.studentAlpha)).status, 403);          // someone else's
  assert.equal((await call("GET", one(ctx.students.Alpha))).status, 401);
  assert.equal((await call("GET", one(ctx.students.Alpha), ctx.otherAdmin)).status, 404);            // other school
});

test("validation", { skip }, async () => {
  assert.equal((await call("GET", `/report-data/${ctx.students.Alpha}/Fourth%20Term/${enc(SESSION)}`, ctx.admin)).status, 400);
  assert.equal((await call("GET", `/report-data/${ctx.students.Alpha}/${enc(TERM)}/2026`, ctx.admin)).status, 400);
  assert.equal((await call("GET", `/report-data/11111111-1111-4111-8111-111111111111/${enc(TERM)}/${enc(SESSION)}`, ctx.admin)).status, 404);
});

test("class batch: ordered by position, admin only, other school 404", { skip }, async () => {
  const q = `classId=${ctx.classId}&term=${enc(TERM)}&session=${enc(SESSION)}`;
  const r = await call("GET", `/report-data/class?${q}`, ctx.admin);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const d = r.body.data;
  assert.equal(d.classSize, 4);
  assert.deepEqual(d.cards.map((x) => x.student.fullName), ["S Alpha", "S Bravo", "S Charlie", "S Delta"]);
  assert.deepEqual(d.cards.map((x) => x.summary.position), [1, 2, 3, null]);
  assert.equal(d.cards[0].remarks.teacher, "Keep it up");
  assert.equal(d.cards[0].subjects.find((s) => s.code === "ENG").teacher.includes("Tom Teach"), true);
  assert.equal((await call("GET", `/report-data/class?${q}`, ctx.teacher)).status, 403);
  assert.equal((await call("GET", `/report-data/class?${q}`, ctx.studentAlpha)).status, 403);
  assert.equal((await call("GET", `/report-data/class?${q}`, ctx.otherAdmin)).status, 404);
  assert.equal((await call("GET", `/report-data/class?classId=${ctx.emptyClassId}&term=${enc(TERM)}&session=${enc(SESSION)}`, ctx.admin)).body.data.cards.length, 0);
  assert.equal((await call("GET", `/report-data/class?classId=bad&term=${enc(TERM)}&session=${enc(SESSION)}`, ctx.admin)).status, 400);
});
