// Integration checks for /term-details and its effect on /report-data. Needs a running API on a test database:
//
//   API_URL=http://localhost:3000/api/v1 SUPER_EMAIL=... SUPER_PASSWORD=... node --test tests/termDetail.integration.test.js
//
// Without API_URL every test is skipped.
import test from "node:test";
import assert from "node:assert/strict";

const API = process.env.API_URL;
const skip = !API;
const run = (Date.now() + 11).toString(36);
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
const detail = (token, term = TERM, session = SESSION) => call("GET", `/term-details?term=${enc(term)}&session=${enc(session)}`, token);

test("setup: two schools, a scheme, a class, a teacher and a student", { skip }, async () => {
  const superToken = await login(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  const mkSchool = async (tag) => {
    const r = await call("POST", "/super/schools", superToken, {
      name: `Term School ${tag} ${run}`, code: `T${tag}${run}`.toUpperCase().slice(0, 18), address: "Mutengene", phone: "670000000",
      admin: { firstName: "Ada", lastName: "Admin", email: `admin-${tag}-${run}@td.test`, password: "AdminPass12345" },
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return login(`admin-${tag}-${run}@td.test`, "AdminPass12345");
  };
  ctx.admin = await mkSchool("a");
  ctx.other = await mkSchool("b");
  assert.equal((await call("POST", "/grading/scheme/preset", ctx.admin, { preset: "frankvic" })).status, 200);
  ctx.classId = (await call("POST", "/classes", ctx.admin, { name: "Form 1" })).body.data.id;
  const t = await call("POST", "/teachers/with-account", ctx.admin, { firstName: "Tom", lastName: "Teach", email: `t-${run}@td.test`, staffId: `T${run}`, password: "TeacherPass12345" });
  assert.equal(t.status, 201, JSON.stringify(t.body));
  ctx.teacher = await login(`t-${run}@td.test`, "TeacherPass12345");
  const s = await call("POST", "/students/with-account", ctx.admin, { firstName: "S", lastName: "Alpha", gender: "Male", dateOfBirth: "2012-01-01", admissionNumber: `A${run}`, classId: ctx.classId, email: `s-${run}@td.test`, password: "StudentPass12345" });
  assert.equal(s.status, 201, JSON.stringify(s.body));
  ctx.studentId = s.body.data.student?.id || s.body.data.id;
  ctx.student = await login(`s-${run}@td.test`, "StudentPass12345");
});

test("nothing saved: nulls, and the card prints no place or resumption date", { skip }, async () => {
  const r = await detail(ctx.admin);
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.data.issuedAt, r.body.data.issuedOn, r.body.data.resumesOn], [null, null, null]);
  const card = (await call("GET", `/report-data/${ctx.studentId}/${enc(TERM)}/${enc(SESSION)}`, ctx.admin)).body.data;
  assert.equal(card.term.issuedAt, null);
  assert.equal(card.term.resumesOn, null);
});

test("save, read back, and every card shows it", { skip }, async () => {
  const put = await call("PUT", "/term-details", ctx.admin, { term: TERM, session: SESSION, issuedAt: " Mutengene ", issuedOn: "2026-12-18", resumesOn: "2027-01-05" });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  assert.deepEqual([put.body.data.issuedAt, put.body.data.issuedOn, put.body.data.resumesOn], ["Mutengene", "2026-12-18", "2027-01-05"]);
  assert.equal((await detail(ctx.teacher)).body.data.resumesOn, "2027-01-05");
  const card = (await call("GET", `/report-data/${ctx.studentId}/${enc(TERM)}/${enc(SESSION)}`, ctx.admin)).body.data;
  assert.deepEqual([card.term.issuedAt, card.term.issuedOn, card.term.resumesOn], ["Mutengene", "2026-12-18", "2027-01-05"]);
  const own = (await call("GET", `/report-data/${ctx.studentId}/${enc(TERM)}/${enc(SESSION)}`, ctx.student)).body.data;
  assert.equal(own.term.issuedAt, "Mutengene");
  const batch = (await call("GET", `/report-data/class?classId=${ctx.classId}&term=${enc(TERM)}&session=${enc(SESSION)}`, ctx.admin)).body.data;
  assert.equal(batch.cards[0].term.resumesOn, "2027-01-05");
  // another term is untouched
  assert.equal((await detail(ctx.admin, "Second Term")).body.data.issuedAt, null);
});

test("update one field, clear another; a left-out field stays", { skip }, async () => {
  const r = await call("PUT", "/term-details", ctx.admin, { term: TERM, session: SESSION, resumesOn: "2027-01-12", issuedOn: null });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.data.issuedAt, r.body.data.issuedOn, r.body.data.resumesOn], ["Mutengene", null, "2027-01-12"]);
  const card = (await call("GET", `/report-data/${ctx.studentId}/${enc(TERM)}/${enc(SESSION)}`, ctx.admin)).body.data;
  assert.match(card.term.issuedOn, /^\d{4}-\d{2}-\d{2}$/, "cleared issue date falls back to today");
  const cleared = await call("PUT", "/term-details", ctx.admin, { term: TERM, session: SESSION, issuedAt: "" });
  assert.equal(cleared.body.data.issuedAt, null);
});

test("validation and who may write", { skip }, async () => {
  const bad = (body) => call("PUT", "/term-details", ctx.admin, { term: TERM, session: SESSION, ...body });
  assert.equal((await bad({ resumesOn: "05/01/2027" })).status, 400);
  assert.equal((await bad({ resumesOn: "2027-02-30" })).status, 400);
  assert.equal((await bad({ issuedAt: "x".repeat(101) })).status, 400);
  assert.equal((await call("PUT", "/term-details", ctx.admin, { term: "Fourth Term", session: SESSION })).status, 400);
  assert.equal((await call("PUT", "/term-details", ctx.admin, { term: TERM, session: "2026" })).status, 400);
  assert.equal((await call("GET", `/term-details?term=${enc(TERM)}`, ctx.admin)).status, 400);
  assert.equal((await call("PUT", "/term-details", ctx.teacher, { term: TERM, session: SESSION, issuedAt: "X" })).status, 403);
  assert.equal((await call("PUT", "/term-details", ctx.student, { term: TERM, session: SESSION, issuedAt: "X" })).status, 403);
  assert.equal((await detail(ctx.student)).status, 403);
  assert.equal((await call("GET", `/term-details?term=${enc(TERM)}&session=${enc(SESSION)}`)).status, 401);
});

test("another school sees and changes nothing of ours", { skip }, async () => {
  const r = await detail(ctx.other);
  assert.equal(r.body.data.issuedAt, null);
  await call("PUT", "/term-details", ctx.other, { term: TERM, session: SESSION, issuedAt: "Douala" });
  assert.equal((await detail(ctx.admin)).body.data.issuedAt, null, "ours was cleared above, theirs does not leak in");
  assert.equal((await detail(ctx.other)).body.data.issuedAt, "Douala");
});
