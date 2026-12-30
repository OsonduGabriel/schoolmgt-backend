import test from "node:test";
import assert from "node:assert/strict";

const API = process.env.API_URL;
const skip = !API;
const run = (Date.now() + 91).toString(36);

async function call(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const login = async (email, password) => (await call("POST", "/auth/login", null, { email, password })).body.data.token;

test("an admin edits their own school's details; the motto reaches the report card", { skip }, async () => {
  const sa = await login(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  const email = `admin-${run}@sp.test`;
  await call("POST", "/super/schools", sa, { name: `Profile ${run}`, code: `SP${run}`.toUpperCase(), address: "Old road", phone: "670000000", admin: { firstName: "Ada", lastName: "Admin", email, password: "AdminPass12345" } });
  const admin = await login(email, "AdminPass12345");

  const r = await call("PUT", "/school", admin, { motto: "  Quality Knowledge  ", address: "Limbe road", name: "Hijacked", code: "X", status: "suspended" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.data.motto, r.body.data.address, r.body.data.name, r.body.data.phone], ["Quality Knowledge", "Limbe road", `Profile ${run}`, "670000000"]);
  assert.equal((await call("PUT", "/school", admin, { email: "nope" })).status, 400);
  assert.equal((await call("PUT", "/school", admin, { motto: "x".repeat(151) })).status, 400);
  assert.equal((await call("PUT", "/school", admin, { cardDesign: "modern" })).body.data.cardDesign, "modern");
  assert.equal((await call("PUT", "/school", admin, { cardDesign: "<x>" })).status, 400);
  assert.equal((await call("GET", "/school", null)).status, 401);

  await call("POST", "/teachers/with-account", admin, { firstName: "T", lastName: "T", email: `t-${run}@sp.test`, staffId: `T${run}`, password: "TeacherPass12345" });
  const teacher = await login(`t-${run}@sp.test`, "TeacherPass12345");
  assert.equal((await call("GET", "/school", teacher)).status, 200);
  assert.equal((await call("PUT", "/school", teacher, { motto: "no" })).status, 403);

  await call("POST", "/grading/scheme/preset", admin, { preset: "frankvic" });
  const classId = (await call("POST", "/classes", admin, { name: "Form 1" })).body.data.id;
  const id = (await call("POST", "/students", admin, { firstName: "S", lastName: "A", gender: "Male", dateOfBirth: "2012-01-01", admissionNumber: "1", classId })).body.data.id;
  const card = await call("GET", `/report-data/${id}/${encodeURIComponent("First Term")}/${encodeURIComponent("2026/2027")}`, admin);
  assert.equal(card.body.data.school.motto, "Quality Knowledge");
});
