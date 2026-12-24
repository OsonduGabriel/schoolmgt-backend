import test from "node:test";
import assert from "node:assert/strict";
import { annualResults } from "../src/utils/annual.js";

const scheme = { passMark: 10, overallMax: 20, overallBands: [{ minPercent: 50, label: "FAIR" }, { minPercent: 0, label: "WEAK" }] };
const term = (...list) => ({ rows: list.map(([studentId, average, position]) => ({ studentId, average, position })) });

test("annual average is the mean of the terms available; 10.00 passes, decisions and positions", () => {
  const { students, profile } = annualResults({
    scheme,
    summaries: [
      term(["a", 13.64, 1], ["b", 9.99, 3], ["c", 10, 2], ["d", 12, 1]),
      term(["a", 8.39, 3], ["b", 9.99, 2], ["c", 9.99, 2], ["d", 12, 1]),
      term(["a", 13.1, 1], ["b", 9.99, 3], ["c", 10, 2]),
    ],
    granted: new Set(["b"]),
  });
  assert.deepEqual([students.get("a").average, students.get("a").decision, students.get("a").position], [11.71, "PASSED", 2]);
  assert.deepEqual([students.get("b").average, students.get("b").decision, students.get("b").granted], [9.99, "FAILED", true]);
  assert.deepEqual([students.get("c").average, students.get("c").decision], [10, "PASSED"]); // 9.997 shows as 10.00
  assert.deepEqual([students.get("d").average, students.get("d").decision, students.get("d").position], [12, "PASSED", 1]);
  assert.equal(profile.studentsWithResults, 4);
  assert.equal(profile.percentPassed, 75);
});
