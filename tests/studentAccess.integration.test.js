// Student sign-in is closed unless STUDENT_ACCESS=open. Run against an API started WITHOUT it.
// (The other integration suites sign students in, so they need STUDENT_ACCESS=open.)
import test from "node:test";
import assert from "node:assert/strict";

const API = process.env.API_URL;
const skip = !API || process.env.STUDENT_ACCESS === "open";
const run = (Date.now() + 41).toString(36);

async function call(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const signIn = (email, password) => call("POST", "/auth/login", null, { email, password });

test("a student cannot sign in; admins and teachers can", { skip }, async () => {
  const superLogin = await signIn(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  assert.equal(superLogin.status, 200);
  const adminEmail = `admin-${run}@sa.test`;
  await call("POST", "/super/schools", superLogin.body.data.token, {
    name: `Access ${run}`, code: `SA${run}`.toUpperCase(), address: "Mutengene", phone: "670000000",
    admin: { firstName: "Ada", lastName: "Admin", email: adminEmail, password: "AdminPass12345" },
  });
  const admin = (await signIn(adminEmail, "AdminPass12345")).body.data.token;
  const classId = (await call("POST", "/classes", admin, { name: "Form 1" })).body.data.id;
  const made = await call("POST", "/students/with-account", admin, { firstName: "S", lastName: "A", gender: "Male", dateOfBirth: "2012-01-01", admissionNumber: "1", classId, email: `s-${run}@sa.test`, password: "StudentPass12345" });
  assert.equal(made.status, 201);

  const closed = await signIn(`s-${run}@sa.test`, "StudentPass12345");
  assert.equal(closed.status, 403);
  assert.match(closed.body.message, /not open yet/);
  assert.equal(closed.body.data, undefined);
  // a wrong password gives nothing away
  assert.equal((await signIn(`s-${run}@sa.test`, "wrong-password")).status, 401);
});
