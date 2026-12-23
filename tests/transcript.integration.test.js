// Transcripts from grading scheme marks, including after a change of class. Needs a running API.
import test from "node:test";
import assert from "node:assert/strict";

const API = process.env.API_URL;
const skip = !API;
const run = (Date.now() + 57).toString(36);
const SESSION = "2026/2027";

async function call(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const login = async (email, password) => (await call("POST", "/auth/login", null, { email, password })).body.data.token;

test("a transcript keeps the class, coefficients and position of each term", { skip }, async () => {
  const sa = await login(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  const email = `admin-${run}@tr.test`;
  await call("POST", "/super/schools", sa, { name: `Trans ${run}`, code: `TR${run}`.toUpperCase(), address: "Mutengene", phone: "670000000", admin: { firstName: "Ada", lastName: "Admin", email, password: "AdminPass12345" } });
  const admin = await login(email, "AdminPass12345");
  await call("POST", "/grading/scheme/preset", admin, { preset: "frankvic" });
  const id = async (path, body) => (await call("POST", path, admin, body)).body.data.id;
  const form1 = await id("/classes", { name: "Form 1" });
  const form2 = await id("/classes", { name: "Form 2" });
  const maths = await id("/subjects", { name: "Maths", code: "MAT" });
  const english = await id("/subjects", { name: "English", code: "ENG" });
  await call("PUT", `/classes/${form1}/subjects`, admin, { subjects: [{ subjectId: maths, coefficient: 4 }, { subjectId: english, coefficient: 1 }] });
  const student = (lastName, n) => id("/students", { firstName: "S", lastName, gender: "Male", dateOfBirth: "2012-01-01", admissionNumber: n, classId: form1 });
  const a = await student("Alpha", "1");
  const b = await student("Beta", "2");
  for (const [subjectId, scores] of [[maths, [15, 5]], [english, [10, 20]]]) {
    const r = await call("POST", "/marks/bulk", admin, { classId: form1, subjectId, term: "First Term", session: SESSION, records: [{ studentId: a, scores: { SEQ1: scores[0] } }, { studentId: b, scores: { SEQ1: scores[1] } }] });
    assert.ok(r.status < 300, JSON.stringify(r.body));
  }
  const transcript = async () => (await call("GET", `/results/transcript/${a}`, admin)).body.data;
  const before = await transcript();
  const t = before.terms[0];
  assert.deepEqual([t.system, t.className, t.average, t.position, t.ranked, t.totalCoef], ["scheme", "Form 1", 14, 1, 2, 5]);
  assert.deepEqual([before.overallAverage, before.overallOutOf], [14, 20]);

  assert.equal((await call("PUT", `/students/${a}`, admin, { classId: form2 })).status, 200);
  assert.deepEqual((await transcript()).terms[0], t);
  // and for the classmate who stayed
  const other = (await call("GET", `/results/transcript/${b}`, admin)).body.data.terms[0];
  assert.deepEqual([other.average, other.position, other.ranked], [8, 2, 2]);
});
