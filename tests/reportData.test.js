// Run with: node --test tests/reportData.test.js   (no database needed)
import test from "node:test";
import assert from "node:assert/strict";
import { PRESETS } from "../src/utils/gradingPresets.js";
import { activeAssessments, buildClassSummary } from "../src/utils/gradingEngine.js";
import { buildStudentReportData, ordinal } from "../src/utils/reportData.js";

const scheme = { ...PRESETS.frankvic, name: "Frankvic" };
const assessments = activeAssessments(scheme.assessments, "First Term");
const subjects = [
  { subjectId: "eng", name: "English", code: "ENG", coefficient: 5, groupName: "ARTS", order: 1 },
  { subjectId: "mat", name: "Maths", code: "MAT", coefficient: 5, groupName: "SCIENCE", order: 2 },
  { subjectId: "pe", name: "PE", code: "PE", coefficient: 2, groupName: "OTHER", order: 3 },
];
// Alpha: ENG 14/16 -> 15, MAT 10/12 -> 11, PE 18/18 -> 18 ; Bravo: ENG 14/14, MAT 14/14, PE SEQ1 6 ; Charlie: MAT only
const marks = [
  ["a", "eng", "SEQ1", 14], ["a", "eng", "SEQ2", 16], ["a", "mat", "SEQ1", 10], ["a", "mat", "SEQ2", 12], ["a", "pe", "SEQ1", 18], ["a", "pe", "SEQ2", 18],
  ["b", "eng", "SEQ1", 14], ["b", "eng", "SEQ2", 14], ["b", "mat", "SEQ1", 14], ["b", "mat", "SEQ2", 14], ["b", "pe", "SEQ1", 6],
  ["c", "mat", "SEQ1", 8], ["c", "mat", "SEQ2", 9],
].map(([studentId, subjectId, key, score]) => ({ studentId, subjectId, key, score }));

const base = buildClassSummary({ scheme, assessments, subjects, students: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], marks });
const summary = {
  ...base, configured: true, classSize: 4,
  assessments: assessments.map((x) => ({ key: x.key, label: x.label, maxScore: x.maxScore })),
};
const card = (id, extra = {}) => buildStudentReportData({
  school: { name: "Frankvic High School" }, student: { id, firstName: id.toUpperCase(), lastName: "Test", gender: "Male", dateOfBirth: "2012-01-01", admissionNumber: "X1" },
  className: "Form 1 A", term: "First Term", session: "2026/2027", scheme, summary,
  row: summary.rows.find((r) => r.studentId === id), issuedOn: "2026-12-19", ...extra,
});

test("ordinals", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 103, 111].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "103rd", "111th"]);
  assert.equal(ordinal(null), null);
});

test("a full card: subjects by group, totals, position, appreciation", () => {
  const c = card("a", { teachersBySubject: new Map([["eng", ["Tom Teach", "Ann Co"]]]), remarks: { teacherRemark: "Good", principalRemark: null } });
  assert.equal(c.student.fullName, "A Test");
  assert.equal(c.term.issuedOn, "2026-12-19");
  assert.deepEqual(c.groups.map((g) => g.name), ["ARTS", "SCIENCE", "OTHER"]);
  const eng = c.subjects.find((s) => s.code === "ENG");
  assert.deepEqual([eng.scores.SEQ1, eng.scores.SEQ2, eng.average, eng.total, eng.maxTotal, eng.remark, eng.rank], [14, 16, 15, 75, 100, "CWA", 1]);
  assert.equal(eng.teacher, "Tom Teach, Ann Co");
  assert.equal(c.subjects.find((s) => s.code === "PE").remark, "CVWA"); // 18 at coefficient 2 -> 90%
  assert.deepEqual(c.groups[2], { name: "OTHER", listedCoef: 2, totalCoef: 2, totalMarks: 36, average: 18, subjects: [c.subjects[2]] });
  assert.equal(c.summary.grandTotal, 166);
  assert.equal(c.summary.maxTotal, 240);          // (5 + 5 + 2) x 20
  assert.equal(c.summary.classTotalCoef, 12);
  assert.equal(c.summary.average, 13.83);
  assert.equal(c.summary.position, 1);
  assert.equal(c.summary.positionOrdinal, "1st");
  assert.equal(c.summary.classSize, 4);
  assert.equal(c.summary.appreciation, "AVERAGE");
  assert.equal(c.summary.honourRoll, true);
  assert.deepEqual(c.summary.workHardIn, []);          // 15, 11 and 18 all reach the pass mark of 10
});

test("work-hard-in lists the subjects under the pass mark; a missing subject is left out of the average", () => {
  const b = card("b");
  assert.equal(b.summary.subjectCount, 3);
  assert.deepEqual(b.summary.workHardIn, ["PE"]);      // PE 6 < 10
  const c = card("c");
  assert.equal(c.summary.subjectCount, 1);
  assert.equal(c.summary.totalCoef, 5);
  assert.equal(c.summary.average, 8.5);
  assert.equal(c.summary.passed, false);
  assert.equal(c.subjects.find((s) => s.code === "ENG").hasMarks, false);
  assert.equal(c.subjects.find((s) => s.code === "ENG").total, null);
  assert.equal(c.groups[0].average, null);             // ARTS has no marks
});

test("a student without marks: hasResults false, nothing invented", () => {
  const d = card("d");
  assert.equal(d.summary.hasResults, false);
  assert.equal(d.summary.position, null);
  assert.equal(d.summary.positionOrdinal, null);
  assert.equal(d.summary.grandTotal, null);
  assert.deepEqual(d.summary.workHardIn, []);
  assert.equal(d.remarks.teacher, null);
});

test("legend data, profile and blank discipline", () => {
  const c = card("a");
  assert.equal(c.scheme.overallBands.length, 7);
  assert.equal(c.scheme.subjectBandRules.length, 1);
  assert.deepEqual(c.scheme.assessments.map((x) => x.key), ["SEQ1", "SEQ2"]);
  assert.equal(c.profile.studentsWithResults, 3);
  assert.deepEqual(Object.values(c.discipline), [null, null, null, null, null]);
});

test("term details entered by the admin reach every card; without them the old defaults stay", () => {
  const plain = card("a");
  assert.deepEqual([plain.term.issuedAt, plain.term.resumesOn, plain.term.issuedOn], [null, null, "2026-12-19"]);
  const detail = { issuedAt: "Mutengene", issuedOn: "2026-12-18", resumesOn: "2027-01-05" };
  const withDetail = card("b", { termDetail: detail });
  assert.deepEqual([withDetail.term.issuedAt, withDetail.term.resumesOn, withDetail.term.issuedOn], ["Mutengene", "2027-01-05", "2026-12-18"]);
  const partial = card("c", { termDetail: { issuedAt: "Buea", issuedOn: null, resumesOn: null } });
  assert.deepEqual([partial.term.issuedAt, partial.term.resumesOn, partial.term.issuedOn], ["Buea", null, "2026-12-19"], "a missing issue date falls back to today");
});
