// Promotion keeps past results with the class they belong to. Needs a running API.
import test from "node:test";
import assert from "node:assert/strict";

const API = process.env.API_URL;
const skip = !API;
const run = (Date.now() + 73).toString(36);
const OLD = "2025/2026";
const enc = encodeURIComponent;
const q = `term=${enc("First Term")}&session=${enc(OLD)}`;

async function call(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const login = async (email, password) => (await call("POST", "/auth/login", null, { email, password })).body.data.token;

test("promotion, past report cards and undo", { skip }, async () => {
  const sa = await login(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  const school = async (tag) => {
    const email = `admin-${tag}-${run}@pm.test`;
    await call("POST", "/super/schools", sa, { name: `Promo ${tag} ${run}`, code: `P${tag}${run}`.toUpperCase().slice(0, 18), address: "Mutengene", phone: "670000000", admin: { firstName: "Ada", lastName: "Admin", email, password: "AdminPass12345" } });
    return login(email, "AdminPass12345");
  };
  const admin = await school("a");
  const other = await school("b");
  await call("POST", "/grading/scheme/preset", admin, { preset: "frankvic" });
  const id = async (path, body) => (await call("POST", path, admin, body)).body.data.id;
  const form1 = await id("/classes", { name: "Form 1" });
  const form2 = await id("/classes", { name: "Form 2" });
  const form3 = await id("/classes", { name: "Form 3" });
  const maths = await id("/subjects", { name: "Maths", code: "MAT" });
  const student = (lastName, n, classId) => id("/students", { firstName: "S", lastName, gender: "Male", dateOfBirth: "2012-01-01", admissionNumber: n, classId });
  const a = await student("Alpha", "1", form1);
  const b = await student("Beta", "2", form1);
  const c = await student("Gamma", "3", form2);
  const mark = (classId, records) => call("POST", "/marks/bulk", admin, { classId, subjectId: maths, term: "First Term", session: OLD, records });
  assert.ok((await mark(form1, [{ studentId: a, scores: { SEQ1: 15 } }, { studentId: b, scores: { SEQ1: 5 } }])).status < 300);
  assert.ok((await mark(form2, [{ studentId: c, scores: { SEQ1: 11 } }])).status < 300);

  const card = async (s) => (await call("GET", `/report-data/${s}/${enc("First Term")}/${enc(OLD)}`, admin)).body.data;
  const batch = async (classId) => (await call("GET", `/report-data/class?classId=${classId}&${q}`, admin)).body.data.cards.map((x) => x.student.id).sort();
  const subj = maths;
  assert.equal((await call("POST", "/results", admin, { studentId: a, subjectId: subj, term: "First Term", session: OLD, caScore: 20, examScore: 30 })).status, 201);
  const oldCard = async () => (await call("GET", `/results/report-card/${a}/${enc("First Term")}/${enc(OLD)}`, admin)).body.data.student;
  const beforeOld = await oldCard();
  const beforeA = await card(a);
  const beforeB = await card(b);
  const listed = async (classId) => (await call("GET", `/promotions?classId=${classId}&session=${enc(OLD)}`, admin)).body.data;
  const promote = (classId, toClassId, students, token = admin) => call("POST", "/promotions", token, { classId, toClassId, session: OLD, students });

  assert.equal((await promote(form1, form2, [{ studentId: a, action: "move" }], other)).status, 404);
  assert.equal((await promote(form1, form1, [{ studentId: a, action: "move" }])).status, 400);
  assert.equal((await promote(form1, form2, [{ studentId: c, action: "move" }])).status, 409);

  // the lower class first: the newcomers must not be offered again from the class above
  const r = await promote(form1, form2, [{ studentId: a, action: "move" }, { studentId: b, action: "repeat" }]);
  assert.deepEqual(r.body.data, { moved: 1, repeating: 1 }, JSON.stringify(r.body));
  assert.deepEqual((await listed(form2)).students.map((s) => s.id), [c]);
  assert.deepEqual(await batch(form2), [c]);
  assert.equal((await promote(form2, form3, [{ studentId: c, action: "move" }])).status, 200);
  assert.equal((await promote(form2, form3, [{ studentId: a, action: "move" }])).status, 409);

  // past records are unchanged, although both students' details are not
  assert.deepEqual(await card(a), beforeA);
  assert.deepEqual(await card(b), beforeB);
  const old = await oldCard();
  assert.deepEqual([old.className, old.repeater, old.classMaster], [beforeOld.className, beforeOld.repeater, beforeOld.classMaster]);
  assert.deepEqual(await batch(form1), [a, b].sort());
  assert.deepEqual(await batch(form2), [c]);
  const now = async (s) => (await call("GET", `/students/${s}`, admin)).body.data;
  assert.deepEqual([(await now(a)).classId, (await now(a)).repeater, (await now(b)).classId, (await now(b)).repeater], [form2, false, form1, true]);
  // an old mark can still be corrected from the old class
  assert.ok((await mark(form1, [{ studentId: a, scores: { SEQ1: 16 } }])).status < 300);
  assert.equal((await card(a)).summary.average, 16);
  assert.equal((await call("DELETE", `/classes/${form1}`, admin)).status, 400);

  const undone = await call("DELETE", `/promotions?classId=${form1}&session=${enc(OLD)}`, admin);
  assert.deepEqual(undone.body.data, { restored: 2, leftAlone: 0 });
  assert.deepEqual([(await now(a)).classId, (await now(b)).repeater], [form1, false]);
  assert.equal((await listed(form1)).students.length, 2);
});
