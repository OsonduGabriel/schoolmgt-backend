import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { loginLimiter } from "../src/middleware/loginLimiter.js";

// runs one sign-in through the limiter; `result` is the status the login itself would give
function attempt(email, ip, result) {
  const res = new EventEmitter();
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = () => res;
  let passed = false;
  loginLimiter({ body: { email }, ip }, res, () => { passed = true; res.statusCode = result; });
  res.emit("finish");
  return passed ? res.statusCode : 429;
}

test("ten wrong passwords block that address, also for the right password", () => {
  for (let i = 0; i < 10; i++) assert.equal(attempt("a@x.test", "1", 401), 401);
  assert.equal(attempt("A@X.test ", "1", 200), 429);
  assert.equal(attempt("a@x.test", "2", 200), 200); // the real owner elsewhere still gets in
});

test("a successful sign-in clears the count", () => {
  for (let i = 0; i < 9; i++) attempt("b@x.test", "1", 401);
  assert.equal(attempt("b@x.test", "1", 200), 200);
  assert.equal(attempt("b@x.test", "1", 401), 401);
});

test("changing address does not give unlimited guesses", () => {
  for (let i = 0; i < 30; i++) assert.equal(attempt("c@x.test", `ip${i}`, 401), 401);
  assert.equal(attempt("c@x.test", "new", 401), 429);
});

test("refusals that are not a wrong password are not counted", () => {
  for (let i = 0; i < 20; i++) assert.equal(attempt("d@x.test", "1", 403), 403);
});
