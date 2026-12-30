// Subject analysis. Needs a running API:
//   API_URL=... SUPER_EMAIL=... SUPER_PASSWORD=... node --test tests/subjectAnalysis.integration.test.js
import test from "node:test";
import assert from "node:assert/strict";

const API = process.env.API_URL;
const skip = !API;
const run = (Date.now() + 41).toString(36);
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
const card = (id = ctx.s1) => call("GET", `/report-data/${id}/${enc(TERM)}/${enc(SESSION)}`, ctx.admin);
const sheet = (token, classId = ctx.classId) => call("GET", `/conduct?classId=${classId}&term=${enc(TERM)}&session=${enc(SESSION)}`, token);
const save = (token, records, classId = ctx.classId) => call("PUT", "/conduct", token, { classId, term: TERM, session: SESSION, records });

test("setup", { skip }, async () => {
  const superToken = await login(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  const school = async (tag) => {
    const email = `admin-${tag}-${run}@sa.test`;
    const r = await call("POST", "/super/schools", superToken, {
      name: `Analysis ${tag} ${run}`, code: `N${tag}${run}`.toUpperCase().slice(0, 18), address: "Mutengene", phone: "670000000",
      admin: { firstName: "Ada", lastName: "Admin", email, password: "AdminPass12345" },
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return login(email, "AdminPass12345");
  };
  ctx.admin = await school("a");
  ctx.other = await school("b");
  assert.equal((await call("POST", "/grading/scheme/preset", ctx.admin, { preset: "frankvic" })).status, 200);
  ctx.classId = (await call("POST", "/classes", ctx.admin, { name: "Form 1" })).body.data.id;
  ctx.class2 = (await call("POST", "/classes", ctx.admin, { name: "Form 2" })).body.data.id;
  const teacher = async (token, tag) => {
    const email = `${tag}-${run}@sa.test`;
    const r = await call("POST", "/teachers/with-account", token, { firstName: tag, lastName: "Teach", email, staffId: `${tag}${run}`, password: "TeacherPass12345" });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return { id: r.body.data.teacher.id, token: await login(email, "TeacherPass12345") };
  };
  ctx.master = await teacher(ctx.admin, "Mary");
  ctx.plain = await teacher(ctx.admin, "Paul");
  ctx.foreign = await teacher(ctx.other, "Far");
  const student = async (lastName, admissionNumber, extra) => {
    const r = await call("POST", "/students", ctx.admin, { firstName: "S", lastName, gender: "Male", dateOfBirth: "2012-01-01", admissionNumber, classId: ctx.classId, ...extra });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body.data.id;
  };
  ctx.s1 = await student("Alpha", "FHS/26/007", { repeater: true });
  ctx.s2 = await student("Beta", "FHS/26/112");
});


const analysis = (token, term = TERM, classId = ctx.classId) =>
  call("GET", `/analysis/subjects?classId=${classId}&term=${enc(term)}&session=${enc(SESSION)}`, token);

test("figures per subject, by gender and against the previous term", { skip }, async () => {
  const maths = (await call("POST", "/subjects", ctx.admin, { name: "Mathematics", code: "MATH" })).body.data.id;
  assert.equal((await call("PUT", `/classes/${ctx.classId}/subjects`, ctx.admin, { subjects: [{ subjectId: maths, coefficient: 5 }] })).status, 200);
  assert.equal((await call("PUT", `/students/${ctx.s2}`, ctx.admin, { gender: "Female" })).status, 200);
  const enter = async (term, a, b) => {
    const r = await call("POST", "/marks/bulk", ctx.admin, { classId: ctx.classId, subjectId: maths, term, session: SESSION, records: [{ studentId: ctx.s1, scores: a }, { studentId: ctx.s2, scores: b }] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  };
  await enter(TERM, { SEQ1: 16, SEQ2: 18 }, { SEQ1: 6 });
  await enter("Second Term", { SEQ3: 12 }, { SEQ3: 14 });

  let r = await analysis(ctx.admin);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const s = r.body.data.subjects[0];
  assert.deepEqual([s.sat, s.missing, s.average, s.highest, s.lowest, s.passed, s.failed, s.passRate, s.change], [2, 0, 11.5, 17, 6, 1, 1, 50, null]);
  assert.deepEqual([s.male.passRate, s.female.passRate], [100, 0]);
  assert.deepEqual([s.failRate, s.male.failRate, s.female.failRate], [50, 0, 100]);
  assert.deepEqual(s.assessments.map((a) => [a.key, a.entered, a.average]), [["SEQ1", 2, 11], ["SEQ2", 1, 18]]);
  assert.equal(s.bands.reduce((n, b) => n + b.count, 0), 2);
  assert.equal(s.students[0].id, ctx.s2);
  assert.deepEqual(s.trend.map((t) => t.average), [11.5, 13, null]);

  r = await analysis(ctx.admin, "Second Term");
  assert.deepEqual([r.body.data.subjects[0].change, r.body.data.subjects[0].passRate], [1.5, 100]);
});

test("only the admin and the class master of the class may read it", { skip }, async () => {
  assert.equal((await analysis(ctx.master.token)).status, 403);
  assert.equal((await call("PUT", `/classes/${ctx.classId}/class-master`, ctx.admin, { teacherId: ctx.master.id })).status, 200);
  assert.equal((await analysis(ctx.master.token)).status, 200);
  assert.equal((await analysis(ctx.master.token, TERM, ctx.class2)).status, 403);
  assert.equal((await analysis(ctx.plain.token)).status, 403);
  assert.equal((await analysis(ctx.other)).status, 404);
  assert.equal((await analysis(null)).status, 401);
  assert.equal((await analysis(ctx.admin, "Fourth Term")).status, 400);
});

test("school overview: every class and subject, weakest first, admin only", { skip }, async () => {
  const get = (token, term = TERM) => call("GET", `/analysis/school?term=${enc(term)}&session=${enc(SESSION)}`, token);
  const r = await get(ctx.admin);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const d = r.body.data;
  assert.deepEqual([d.school.students, d.school.sat, d.school.passed, d.school.failRate, d.school.average], [2, 2, 1, 50, 11.5]);
  assert.equal(d.classes.length, 1); // the empty class is left out
  assert.deepEqual([d.subjects[0].name, d.subjects[0].classes, d.subjects[0].passRate], ["Mathematics", 1, 50]);
  assert.deepEqual([d.classSubjects[0].class.id, d.classSubjects[0].failed], [ctx.classId, 1]);
  assert.equal((await get(ctx.master.token)).status, 403);
  assert.equal((await get(ctx.other)).status, 409); // that school has no grading scheme
  assert.equal((await get(ctx.admin, "Fourth Term")).status, 400);
});
