// Integration checks for the grading scheme, class subjects and marks.
// Needs a running API on an EMPTY test database (never your live one):
//
//   API_URL=http://localhost:3000/api/v1 SUPER_EMAIL=... SUPER_PASSWORD=... node --test tests/grading.integration.test.js
//
// Without API_URL every test is skipped, so `npm test` still passes with no server.
import test from "node:test";
import assert from "node:assert/strict";

const API = process.env.API_URL;
const skip = !API;
const run = Date.now().toString(36);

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
const TERM = "First Term";
const SESSION = "2026/2027";

test("setup: school, admin, classes, subjects, teacher, students", { skip }, async () => {
  const superToken = await login(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  const school = await call("POST", "/super/schools", superToken, {
    name: `Grade School ${run}`, code: `GS${run}`.toUpperCase().slice(0, 18),
    admin: { firstName: "Ada", lastName: "Admin", email: `admin-${run}@gs.test`, password: "AdminPass12345" },
  });
  assert.equal(school.status, 201, JSON.stringify(school.body));
  ctx.admin = await login(`admin-${run}@gs.test`, "AdminPass12345");

  const cls = await call("POST", "/classes", ctx.admin, { name: "Form 1", arm: "A" });
  const cls2 = await call("POST", "/classes", ctx.admin, { name: "Form 1", arm: "B" });
  ctx.classId = cls.body.data.id;
  ctx.class2Id = cls2.body.data.id;

  ctx.subjects = {};
  for (const [name, code] of [["English", "ENG"], ["Maths", "MAT"], ["PE", "PE"]]) {
    const s = await call("POST", "/subjects", ctx.admin, { name, code });
    assert.equal(s.status, 201, JSON.stringify(s.body));
    ctx.subjects[code] = s.body.data.id;
  }

  const teacher = await call("POST", "/teachers/with-account", ctx.admin, {
    firstName: "Tom", lastName: "Teach", email: `t-${run}@gs.test`, staffId: `T${run}`, password: "TeacherPass12345",
    assignments: [{ subjectId: ctx.subjects.ENG, classIds: [ctx.classId] }],
  });
  assert.equal(teacher.status, 201, JSON.stringify(teacher.body));
  ctx.teacher = await login(`t-${run}@gs.test`, "TeacherPass12345");

  ctx.students = [];
  for (const [i, last] of ["Alpha", "Bravo", "Charlie"].entries()) {
    const s = await call("POST", "/students", ctx.admin, {
      firstName: "S", lastName: last, gender: "Male", dateOfBirth: "2012-01-01", admissionNumber: `A${run}${i}`, classId: ctx.classId,
    });
    assert.equal(s.status, 201, JSON.stringify(s.body));
    ctx.students.push(s.body.data.id);
  }
  const outsider = await call("POST", "/students", ctx.admin, {
    firstName: "O", lastName: "Outside", gender: "Female", dateOfBirth: "2012-01-01", admissionNumber: `O${run}`, classId: ctx.class2Id,
  });
  ctx.outsider = outsider.body.data.id;
});

test("no scheme yet: scheme is null, sheet is 409", { skip }, async () => {
  const s = await call("GET", "/grading/scheme", ctx.admin);
  assert.equal(s.status, 200);
  assert.equal(s.body.data, null);
  const sheet = await call("GET", `/marks/sheet?classId=${ctx.classId}&subjectId=${ctx.subjects.ENG}&term=${TERM}&session=${SESSION}`, ctx.admin);
  assert.equal(sheet.status, 409);
});

test("presets are listed; only admins may change the scheme", { skip }, async () => {
  const p = await call("GET", "/grading/presets", ctx.admin);
  assert.deepEqual(p.body.data.map((x) => x.id).sort(), ["ca_exam", "frankvic"]);
  const denied = await call("POST", "/grading/scheme/preset", ctx.teacher, { preset: "frankvic" });
  assert.equal(denied.status, 403);
  const bad = await call("POST", "/grading/scheme/preset", ctx.admin, { preset: "nope" });
  assert.equal(bad.status, 400);
});

test("apply the Frankvic preset", { skip }, async () => {
  const r = await call("POST", "/grading/scheme/preset", ctx.admin, { preset: "frankvic" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.combineMethod, "average");
  assert.equal(r.body.data.assessments.length, 6);
  const teacherView = await call("GET", "/grading/scheme", ctx.teacher);
  assert.equal(teacherView.status, 200);
  assert.equal(teacherView.body.data.assessments[0].key, "SEQ1");
});

test("scheme validation", { skip }, async () => {
  const base = (await call("GET", "/grading/scheme", ctx.admin)).body.data;
  const put = (patch) => call("PUT", "/grading/scheme", ctx.admin, { ...base, ...patch });
  assert.equal((await put({ subjectBands: [{ minPercent: 50, label: "X" }] })).status, 400); // no 0 band
  assert.equal((await put({ passMark: 25 })).status, 400); // above the maximum of 20
  assert.equal((await put({ assessments: [{ key: "A", label: "A", maxScore: 20 }, { key: "a", label: "a", maxScore: 20 }] })).status, 400); // duplicate key
  assert.equal((await put({ combineMethod: "median" })).status, 400);
  assert.equal((await put({ assessments: [{ key: "A", label: "A", maxScore: 20, term: "First Term" }] })).status, 400); // other terms empty

  // coefficient rules
  const rule = (extra) => ({ bands: [{ minPercent: 0, label: "X" }], ...extra });
  assert.equal((await put({ subjectBandRules: [rule({})] })).status, 400); // no coefficient limit
  assert.equal((await put({ subjectBandRules: [rule({ minCoefficient: 4, maxCoefficient: 2 })] })).status, 400); // min above max
  assert.equal((await put({ subjectBandRules: [rule({ maxCoefficient: 3, bands: [{ minPercent: 50, label: "X" }] })] })).status, 400); // no 0 band
  assert.equal((await put({ subjectBandRules: [rule({ maxCoefficient: 0 })] })).status, 400);
  assert.equal((await put({ subjectBandRules: "x" })).status, 400);
});

test("the Frankvic preset carries the card's coefficient rule; rules survive a save", { skip }, async () => {
  const scheme = (await call("GET", "/grading/scheme", ctx.admin)).body.data;
  assert.equal(scheme.subjectBandRules.length, 1);
  assert.equal(scheme.subjectBandRules[0].maxCoefficient, 3);
  assert.equal(scheme.subjectBandRules[0].bands[0].minPercent, 90);
  const saved = await call("PUT", "/grading/scheme", ctx.admin, scheme);
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.deepEqual(saved.body.data.subjectBandRules, scheme.subjectBandRules);
});

test("class subjects: coefficients and groups", { skip }, async () => {
  const before = await call("GET", `/classes/${ctx.classId}/subjects`, ctx.admin);
  assert.equal(before.body.data.subjects.length, 3);
  assert.equal(before.body.data.subjects.every((s) => !s.included), true);

  const save = await call("PUT", `/classes/${ctx.classId}/subjects`, ctx.admin, {
    subjects: [
      { subjectId: ctx.subjects.ENG, coefficient: 5, groupName: "arts" },
      { subjectId: ctx.subjects.MAT, coefficient: 5, groupName: "science" },
      { subjectId: ctx.subjects.PE, coefficient: 2, groupName: "other" },
    ],
  });
  assert.equal(save.status, 200, JSON.stringify(save.body));
  assert.deepEqual(save.body.data.subjects.map((s) => [s.name, s.coefficient, s.groupName]),
    [["English", 5, "ARTS"], ["Maths", 5, "SCIENCE"], ["PE", 2, "OTHER"]]);

  assert.equal((await call("PUT", `/classes/${ctx.classId}/subjects`, ctx.admin, { subjects: [{ subjectId: ctx.subjects.ENG, coefficient: 0 }] })).status, 400);
  assert.equal((await call("PUT", `/classes/${ctx.classId}/subjects`, ctx.admin, { subjects: [{ subjectId: ctx.subjects.ENG }, { subjectId: ctx.subjects.ENG }] })).status, 400);
  assert.equal((await call("PUT", `/classes/${ctx.classId}/subjects`, ctx.admin, { subjects: [{ subjectId: "11111111-1111-4111-8111-111111111111" }] })).status, 404);
  assert.equal((await call("PUT", `/classes/${ctx.classId}/subjects`, ctx.teacher, { subjects: [] })).status, 403);

  const copy = await call("POST", `/classes/${ctx.class2Id}/subjects/copy`, ctx.admin, { fromClassId: ctx.classId });
  assert.equal(copy.status, 200);
  assert.equal(copy.body.data.subjects.filter((s) => s.included).length, 3);
});

const sheetUrl = (subject, token = ctx.admin) => call("GET", `/marks/sheet?classId=${ctx.classId}&subjectId=${subject}&term=${TERM}&session=${SESSION}`, token);
const bulk = (subject, records, token = ctx.admin) =>
  call("POST", "/marks/bulk", token, { classId: ctx.classId, subjectId: subject, term: TERM, session: SESSION, records });

test("marks sheet starts empty with the term's assessments", { skip }, async () => {
  const s = await sheetUrl(ctx.subjects.ENG);
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.deepEqual(s.body.data.assessments.map((a) => a.key), ["SEQ1", "SEQ2"]);
  assert.equal(s.body.data.subject.coefficient, 5);
  assert.equal(s.body.data.rows.length, 3);
  assert.equal(s.body.data.rows.every((r) => r.hasMarks === false), true);
});

test("teacher enters English marks; the server calculates", { skip }, async () => {
  const [a, b, c] = ctx.students;
  const r = await bulk(ctx.subjects.ENG, [
    { studentId: a, scores: { SEQ1: 14, SEQ2: 16 } },
    { studentId: b, scores: { SEQ1: 12, SEQ2: 10 } },
    { studentId: c, scores: { SEQ1: 15, SEQ2: 15 } },
  ], ctx.teacher);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.data, { created: 6, updated: 0, unchanged: 0, cleared: 0 });

  const s = await sheetUrl(ctx.subjects.ENG, ctx.teacher);
  const byLast = Object.fromEntries(s.body.data.rows.map((x) => [x.student.lastName, x]));
  assert.equal(byLast.Alpha.average, 15);
  assert.equal(byLast.Alpha.total, 75);
  assert.equal(byLast.Alpha.remark, "CWA");
  assert.equal(byLast.Alpha.rank, 1);
  assert.equal(byLast.Charlie.rank, 1); // equal totals share rank 1
  assert.equal(byLast.Bravo.rank, 3);
});

test("saving again: unchanged, updated, cleared", { skip }, async () => {
  const [a, b] = ctx.students;
  const r = await bulk(ctx.subjects.ENG, [
    { studentId: a, scores: { SEQ1: 14, SEQ2: 17 } },
    { studentId: b, scores: { SEQ1: 12, SEQ2: null } },
  ], ctx.teacher);
  assert.deepEqual(r.body.data, { created: 0, updated: 1, unchanged: 2, cleared: 1 });
  const s = await sheetUrl(ctx.subjects.ENG);
  const bravo = s.body.data.rows.find((x) => x.student.lastName === "Bravo");
  assert.equal(bravo.scores.SEQ2, null);
  assert.equal(bravo.average, 12); // only SEQ1 counts, the empty one is not a zero
  // restore the original value
  await bulk(ctx.subjects.ENG, [{ studentId: a, scores: { SEQ2: 16 } }, { studentId: b, scores: { SEQ2: 10 } }]);
});

test("bad saves change nothing", { skip }, async () => {
  const [a, b] = ctx.students;
  assert.equal((await bulk(ctx.subjects.ENG, [{ studentId: a, scores: { SEQ1: 21 } }])).status, 400);
  assert.equal((await bulk(ctx.subjects.ENG, [{ studentId: a, scores: { SEQ1: -1 } }])).status, 400);
  assert.equal((await bulk(ctx.subjects.ENG, [{ studentId: a, scores: { SEQ1: "abc" } }])).status, 400);
  assert.equal((await bulk(ctx.subjects.ENG, [{ studentId: a, scores: { SEQ3: 10 } }])).status, 400); // second term only
  const outside = await bulk(ctx.subjects.ENG, [{ studentId: a, scores: { SEQ1: 1 } }, { studentId: ctx.outsider, scores: { SEQ1: 1 } }]);
  assert.equal(outside.status, 400);
  const s = await sheetUrl(ctx.subjects.ENG);
  assert.equal(s.body.data.rows.find((x) => x.student.lastName === "Alpha").scores.SEQ1, 14); // untouched
  void b;
});

test("teacher scope: other subject 403; unassigned class 403; no scheme change", { skip }, async () => {
  assert.equal((await sheetUrl(ctx.subjects.MAT, ctx.teacher)).status, 403);
  assert.equal((await bulk(ctx.subjects.MAT, [{ studentId: ctx.students[0], scores: { SEQ1: 10 } }], ctx.teacher)).status, 403);
  const other = await call("GET", `/marks/sheet?classId=${ctx.class2Id}&subjectId=${ctx.subjects.ENG}&term=${TERM}&session=${SESSION}`, ctx.teacher);
  assert.equal(other.status, 403);
  assert.equal((await call("GET", `/marks/class-summary?classId=${ctx.classId}&term=${TERM}&session=${SESSION}`, ctx.teacher)).status, 403);
});

test("admin enters Maths and PE; class summary matches the hand calculation", { skip }, async () => {
  const [a, b, c] = ctx.students;
  await bulk(ctx.subjects.MAT, [
    { studentId: a, scores: { SEQ1: 10, SEQ2: 12 } },
    { studentId: b, scores: { SEQ1: 14, SEQ2: 14 } },
    { studentId: c, scores: { SEQ1: 8, SEQ2: 9 } },
  ]);
  await bulk(ctx.subjects.PE, [
    { studentId: a, scores: { SEQ1: 18, SEQ2: 18 } },
    { studentId: b, scores: { SEQ1: 6 } },
  ]);
  const r = await call("GET", `/marks/class-summary?classId=${ctx.classId}&term=${TERM}&session=${SESSION}`, ctx.admin);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const d = r.body.data;
  assert.equal(d.configured, true);
  assert.equal(d.classSize, 3);
  assert.equal(d.maxTotal, 240);
  const row = Object.fromEntries(d.rows.map((x) => [x.student.lastName, x]));
  assert.equal(row.Alpha.grandTotal, 166);
  assert.equal(row.Alpha.average, 13.83);
  assert.equal(row.Alpha.position, 1);
  assert.equal(row.Charlie.average, 11.75);
  assert.equal(row.Charlie.position, 2);
  assert.equal(row.Bravo.position, 3);
  assert.equal(row.Alpha.appreciation, "AVERAGE");
  assert.equal(row.Alpha.honourRoll, true);
  assert.equal(row.Charlie.passedSubjects, 1);
  assert.deepEqual(d.rows.map((x) => x.student.lastName), ["Alpha", "Charlie", "Bravo"]); // by position
  assert.deepEqual(d.profile, { studentsWithResults: 3, average: 12.33, highest: 13.83, lowest: 11.42, percentPassed: 100 });
});

test("remarks follow the coefficient: CVWA needs 80% at coefficient 5 but 90% at coefficient 3 and 2", { skip }, async () => {
  const T3 = "Third Term";
  const put = await call("PUT", `/classes/${ctx.class2Id}/subjects`, ctx.admin, {
    subjects: [
      { subjectId: ctx.subjects.ENG, coefficient: 5, groupName: "arts" },
      { subjectId: ctx.subjects.MAT, coefficient: 3, groupName: "science" },
      { subjectId: ctx.subjects.PE, coefficient: 2, groupName: "other" },
    ],
  });
  assert.equal(put.status, 200, JSON.stringify(put.body));

  const enter = async (subjectId, a, b) => {
    const r = await call("POST", "/marks/bulk", ctx.admin, {
      classId: ctx.class2Id, subjectId, term: T3, session: SESSION,
      records: [{ studentId: ctx.outsider, scores: { SEQ5: a, SEQ6: b } }],
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const sheet = await call("GET", `/marks/sheet?classId=${ctx.class2Id}&subjectId=${subjectId}&term=${T3}&session=${SESSION}`, ctx.admin);
    assert.equal(sheet.status, 200, JSON.stringify(sheet.body));
    return sheet.body.data.rows.find((x) => x.student.id === ctx.outsider);
  };

  // average 16: 80% -> CVWA at coefficient 5, CWA at coefficient 3 and 2 (needs 18)
  let row = await enter(ctx.subjects.ENG, 16, 16);
  assert.equal(row.total, 80);
  assert.equal(row.remark, "CVWA");
  row = await enter(ctx.subjects.MAT, 16, 16);
  assert.equal(row.total, 48);
  assert.equal(row.remark, "CWA");
  row = await enter(ctx.subjects.PE, 16, 16);
  assert.equal(row.total, 32);
  assert.equal(row.remark, "CWA");

  // average 18: 90% -> CVWA everywhere
  row = await enter(ctx.subjects.MAT, 18, 18);
  assert.equal(row.total, 54);
  assert.equal(row.remark, "CVWA");
  row = await enter(ctx.subjects.PE, 18, 18);
  assert.equal(row.total, 36);
  assert.equal(row.remark, "CVWA");

  // clear the rule: coefficient 3 now follows the 80% bands too
  const scheme = (await call("GET", "/grading/scheme", ctx.admin)).body.data;
  const off = await call("PUT", "/grading/scheme", ctx.admin, { ...scheme, subjectBandRules: [] });
  assert.equal(off.status, 200, JSON.stringify(off.body));
  row = await enter(ctx.subjects.MAT, 16, 16);
  assert.equal(row.remark, "CVWA");
  // put it back for the tests after this one
  assert.equal((await call("PUT", "/grading/scheme", ctx.admin, scheme)).status, 200);

  // remove the marks again, so the next tests still find SEQ5 and SEQ6 unused
  for (const subjectId of [ctx.subjects.ENG, ctx.subjects.MAT, ctx.subjects.PE]) {
    const gone = await call("POST", "/marks/bulk", ctx.admin, {
      classId: ctx.class2Id, subjectId, term: T3, session: SESSION,
      records: [{ studentId: ctx.outsider, scores: { SEQ5: null, SEQ6: null } }],
    });
    assert.equal(gone.status, 200, JSON.stringify(gone.body));
  }
});

test("scheme edits are protected by saved marks", { skip }, async () => {
  const base = (await call("GET", "/grading/scheme", ctx.admin)).body.data;
  const without = { ...base, assessments: base.assessments.filter((a) => a.key !== "SEQ1") };
  assert.equal((await call("PUT", "/grading/scheme", ctx.admin, without)).status, 409);
  const lowered = { ...base, assessments: base.assessments.map((a) => (a.key === "SEQ1" ? { ...a, maxScore: 10 } : a)) };
  assert.equal((await call("PUT", "/grading/scheme", ctx.admin, lowered)).status, 409);
  const ok = { ...base, assessments: base.assessments.filter((a) => a.key !== "SEQ6") };
  assert.equal((await call("PUT", "/grading/scheme", ctx.admin, ok)).status, 200); // no marks on SEQ6
});

test("second term uses SEQ3 and SEQ4", { skip }, async () => {
  const r = await call("GET", `/marks/sheet?classId=${ctx.classId}&subjectId=${ctx.subjects.ENG}&term=Second Term&session=${SESSION}`, ctx.admin);
  assert.deepEqual(r.body.data.assessments.map((a) => a.key), ["SEQ3", "SEQ4"]);
  assert.equal(r.body.data.rows.every((x) => !x.hasMarks), true);
});

test("a preset that would drop an assessment with saved marks is refused (409)", { skip }, async () => {
  const r = await call("POST", "/grading/scheme/preset", ctx.admin, { preset: "ca_exam" });
  assert.equal(r.status, 409); // SEQ1 has marks, so the preset cannot drop it
});

test("another school sees none of it", { skip }, async () => {
  const superToken = await login(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  await call("POST", "/super/schools", superToken, {
    name: `Other School ${run}`, code: `OS${run}`.toUpperCase().slice(0, 18),
    admin: { firstName: "Olu", lastName: "Other", email: `other-${run}@os.test`, password: "OtherPass12345" },
  });
  const other = await login(`other-${run}@os.test`, "OtherPass12345");
  assert.equal((await call("GET", "/grading/scheme", other)).body.data, null);
  assert.equal((await call("GET", `/classes/${ctx.classId}/subjects`, other)).status, 404);
  assert.equal((await call("GET", `/marks/class-summary?classId=${ctx.classId}&term=${TERM}&session=${SESSION}`, other)).status, 404);
});

test("CA + Exam scheme (sum) on a fresh school reproduces the old grading", { skip }, async () => {
  const superToken = await login(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  await call("POST", "/super/schools", superToken, {
    name: `Sum School ${run}`, code: `SS${run}`.toUpperCase().slice(0, 18),
    admin: { firstName: "Sue", lastName: "Sum", email: `sum-${run}@ss.test`, password: "SumPass12345678" },
  });
  const t = await login(`sum-${run}@ss.test`, "SumPass12345678");
  assert.equal((await call("POST", "/grading/scheme/preset", t, { preset: "ca_exam" })).status, 200);
  const cls = (await call("POST", "/classes", t, { name: "JSS1" })).body.data.id;
  const sub = (await call("POST", "/subjects", t, { name: "Civic", code: "CIV" })).body.data.id;
  const st = (await call("POST", "/students", t, {
    firstName: "N", lastName: "One", gender: "Female", dateOfBirth: "2012-02-02", admissionNumber: `N${run}`, classId: cls,
  })).body.data.id;
  const save = await call("POST", "/marks/bulk", t, { classId: cls, subjectId: sub, term: TERM, session: SESSION, records: [{ studentId: st, scores: { CA: 30, EXAM: 39.5 } }] });
  assert.equal(save.status, 200, JSON.stringify(save.body));
  assert.equal((await call("POST", "/marks/bulk", t, { classId: cls, subjectId: sub, term: TERM, session: SESSION, records: [{ studentId: st, scores: { CA: 41 } }] })).status, 400);
  const sheet = await call("GET", `/marks/sheet?classId=${cls}&subjectId=${sub}&term=${TERM}&session=${SESSION}`, t);
  assert.equal(sheet.body.data.rows[0].total, 69.5);
  assert.equal(sheet.body.data.rows[0].remark, "B");
  assert.equal(sheet.body.data.subjectMax, 100);
  // not configured class: summary still works, every subject with marks counts once
  const sum = await call("GET", `/marks/class-summary?classId=${cls}&term=${TERM}&session=${SESSION}`, t);
  assert.equal(sum.body.data.configured, false);
  assert.equal(sum.body.data.rows[0].average, 69.5);
  assert.equal(sum.body.data.rows[0].position, 1);
});
