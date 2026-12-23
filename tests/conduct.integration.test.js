// Class master, discipline and attendance, roll number and repeater. Needs a running API:
//   API_URL=... SUPER_EMAIL=... SUPER_PASSWORD=... node --test tests/conduct.integration.test.js
import test from "node:test";
import assert from "node:assert/strict";

const API = process.env.API_URL;
const skip = !API;
const run = (Date.now() + 29).toString(36);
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
    const email = `admin-${tag}-${run}@cd.test`;
    const r = await call("POST", "/super/schools", superToken, {
      name: `Conduct ${tag} ${run}`, code: `C${tag}${run}`.toUpperCase().slice(0, 18), address: "Mutengene", phone: "670000000",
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
    const email = `${tag}-${run}@cd.test`;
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

test("roll number and repeater", { skip }, async () => {
  let c = (await card()).body.data.student;
  assert.deepEqual([c.rollNo, c.repeater, c.classMaster], ["07", true, null]);
  c = (await card(ctx.s2)).body.data.student;
  assert.deepEqual([c.rollNo, c.repeater], ["12", false]);
  assert.equal((await call("PUT", `/students/${ctx.s2}`, ctx.admin, { repeater: "maybe" })).status, 400);
  assert.equal((await call("PUT", `/students/${ctx.s2}`, ctx.admin, { repeater: true })).status, 200);
  assert.equal((await card(ctx.s2)).body.data.student.repeater, true);
  const r = await call("POST", "/students/with-account", ctx.admin, { firstName: "W", lastName: "Gamma", gender: "Female", dateOfBirth: "2012-01-01", admissionNumber: "FHS/26/3", classId: ctx.classId, email: `w-${run}@cd.test`, repeater: true });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const made = (await card(r.body.data.student.id)).body.data.student;
  assert.deepEqual([made.rollNo, made.repeater], ["03", true]);
});

test("only the admin edits a student record", { skip }, async () => {
  assert.equal((await call("PUT", `/students/${ctx.s2}`, ctx.plain.token, { repeater: false })).status, 403);
  assert.equal((await call("PUT", `/students/${ctx.s2}`, ctx.master.token, { classId: ctx.class2 })).status, 403);
  assert.equal((await call("GET", `/students/${ctx.s2}`, ctx.plain.token)).status, 200);
  assert.equal((await card(ctx.s2)).body.data.student.repeater, true);
});

test("only the admin assigns the class master, and only a teacher of the school", { skip }, async () => {
  const put = (token, teacherId) => call("PUT", `/classes/${ctx.classId}/class-master`, token, { teacherId });
  assert.equal((await put(ctx.master.token, ctx.master.id)).status, 403);
  assert.equal((await put(ctx.admin, ctx.foreign.id)).status, 404);
  assert.equal((await put(ctx.other, ctx.foreign.id)).status, 404);
  assert.equal((await put(ctx.admin, ctx.master.id)).status, 200);
  // the general class update must not be a way round the check
  await call("PUT", `/classes/${ctx.classId}`, ctx.admin, { classMasterId: ctx.foreign.id });
  const listed = (await call("GET", "/classes", ctx.admin)).body.data.find((c) => c.id === ctx.classId);
  assert.equal(listed.classMasterId, ctx.master.id);
  assert.equal(listed.classMaster.User.firstName, "Mary");
  assert.equal((await card()).body.data.student.classMaster, "Mary Teach");
});

test("class master and admin enter discipline; others cannot", { skip }, async () => {
  assert.deepEqual((await card()).body.data.discipline, { punishment: null, absences: null, lateness: null, suspension: null, dismissal: null });
  assert.deepEqual((await call("GET", "/conduct/classes", ctx.master.token)).body.data.map((c) => c.id), [ctx.classId]);
  assert.deepEqual((await call("GET", "/conduct/classes", ctx.plain.token)).body.data, []);
  assert.equal((await call("GET", "/conduct/classes", ctx.admin)).body.data.length, 2);

  const r = await save(ctx.master.token, [{ studentId: ctx.s1, absences: 4, lateness: "1.5", suspension: 0, punishment: " Cleaning " }]);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual((await card()).body.data.discipline, { punishment: "Cleaning", absences: 4, lateness: 1.5, suspension: 0, dismissal: null });
  // left out = unchanged, "" = blank again
  assert.equal((await save(ctx.admin, [{ studentId: ctx.s1, absences: "", dismissal: "No" }])).status, 200);
  const d = (await card()).body.data.discipline;
  assert.deepEqual([d.absences, d.lateness, d.dismissal], [null, 1.5, "No"]);
  assert.equal((await sheet(ctx.master.token)).body.data.rows.find((x) => x.student.id === ctx.s1).lateness, 1.5);

  assert.equal((await sheet(ctx.plain.token)).status, 403);
  assert.equal((await save(ctx.plain.token, [{ studentId: ctx.s1, absences: 1 }])).status, 403);
  assert.equal((await save(ctx.master.token, [{ studentId: ctx.s1, absences: 1 }], ctx.class2)).status, 403);
  assert.equal((await sheet(ctx.other)).status, 404);
  assert.equal((await save(ctx.admin, [{ studentId: ctx.s1, absences: -1 }])).status, 400);
  assert.equal((await save(ctx.admin, [{ studentId: ctx.s1, absences: 9 }, { studentId: ctx.foreign.id, absences: 1 }])).status, 400);
  assert.equal((await card()).body.data.discipline.absences, null);
  const batch = (await call("GET", `/report-data/class?classId=${ctx.classId}&term=${enc(TERM)}&session=${enc(SESSION)}`, ctx.admin)).body.data;
  assert.equal(batch.cards.find((c) => c.student.id === ctx.s1).discipline.punishment, "Cleaning");
  assert.equal(batch.cards[0].student.classMaster, "Mary Teach");
});

test("the card of the earlier CA/Exam system has the same details", { skip }, async () => {
  const subjectId = (await call("POST", "/subjects", ctx.admin, { name: "Maths", code: `M${run}`.slice(0, 10) })).body.data.id;
  assert.equal((await call("POST", "/results", ctx.admin, { studentId: ctx.s1, subjectId, term: TERM, session: SESSION, caScore: 20, examScore: 30 })).status, 201);
  const r = await call("GET", `/results/report-card/${ctx.s1}/${enc(TERM)}/${enc(SESSION)}`, ctx.admin);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.student.rollNo, "07");
  assert.equal(r.body.data.student.classMaster, "Mary Teach");
  assert.equal(r.body.data.discipline.punishment, "Cleaning");
});

test("removing the class master, or deleting that teacher, leaves it blank", { skip }, async () => {
  assert.equal((await call("PUT", `/classes/${ctx.classId}/class-master`, ctx.admin, { teacherId: null })).status, 200);
  assert.equal((await card()).body.data.student.classMaster, null);
  assert.equal((await sheet(ctx.master.token)).status, 403);
  await call("PUT", `/classes/${ctx.classId}/class-master`, ctx.admin, { teacherId: ctx.master.id });
  assert.equal((await call("DELETE", `/teachers/${ctx.master.id}`, ctx.admin)).status, 200);
  assert.equal((await card()).body.data.student.classMaster, null);
});
