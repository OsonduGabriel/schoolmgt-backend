// Run with: npm test   (node --test; no database needed)
import test from "node:test";
import assert from "node:assert/strict";
import { PRESETS } from "../src/utils/gradingPresets.js";
import {
  activeAssessments, computeSubject, buildClassSummary, pickBand, rankValues, subjectMax, bandsForCoefficient,
} from "../src/utils/gradingEngine.js";

const frankvic = PRESETS.frankvic;
const caExam = PRESETS.ca_exam;
const term1 = activeAssessments(frankvic.assessments, "First Term");

test("assessments are chosen per term", () => {
  assert.deepEqual(term1.map((a) => a.key), ["SEQ1", "SEQ2"]);
  assert.deepEqual(activeAssessments(frankvic.assessments, "Second Term").map((a) => a.key), ["SEQ3", "SEQ4"]);
  assert.deepEqual(activeAssessments(caExam.assessments, "Third Term").map((a) => a.key), ["CA", "EXAM"]);
});

test("average method: SEQ1 and SEQ2 /20 averaged, then times the coefficient", () => {
  const r = computeSubject({ scheme: frankvic, assessments: term1, scores: { SEQ1: 14, SEQ2: 16 }, coefficient: 5 });
  assert.equal(r.average, 15);
  assert.equal(r.total, 75);
  assert.equal(r.maxTotal, 100);
  assert.equal(r.percent, 75);
  assert.equal(r.remark, "CWA");
  assert.equal(r.passed, true);
});

test("a missing sequence is skipped, not counted as zero", () => {
  const r = computeSubject({ scheme: frankvic, assessments: term1, scores: { SEQ1: 6 }, coefficient: 2 });
  assert.equal(r.average, 6);
  assert.equal(r.total, 12);
  assert.equal(r.passed, false);
  assert.equal(r.scores.SEQ2, null);
});

test("no scores at all: no marks, nothing calculated", () => {
  const r = computeSubject({ scheme: frankvic, assessments: term1, scores: {}, coefficient: 3 });
  assert.equal(r.hasMarks, false);
  assert.equal(r.total, null);
  assert.equal(r.maxTotal, 60);
});

test("a score of 0 is a real mark", () => {
  const r = computeSubject({ scheme: frankvic, assessments: term1, scores: { SEQ1: 0, SEQ2: 0 }, coefficient: 1 });
  assert.equal(r.hasMarks, true);
  assert.equal(r.average, 0);
  assert.equal(r.remark, "CNA");
});

test("average method scales assessments with different maxima to overallMax", () => {
  const scheme = { ...frankvic };
  const assessments = [{ key: "A", maxScore: 10, order: 1 }, { key: "B", maxScore: 40, order: 2 }];
  const r = computeSubject({ scheme, assessments, scores: { A: 5, B: 40 }, coefficient: 1 });
  assert.equal(r.average, 15); // (50% + 100%) / 2 of 20
});

test("sum method: CA /40 + Exam /60 gives the old grades", () => {
  const as = activeAssessments(caExam.assessments, "First Term");
  assert.equal(subjectMax(caExam, as), 100);
  const r = computeSubject({ scheme: caExam, assessments: as, scores: { CA: 25, EXAM: 45 } });
  assert.equal(r.total, 70);
  assert.equal(r.remark, "A");
  const between = computeSubject({ scheme: caExam, assessments: as, scores: { CA: 30, EXAM: 39.5 } });
  assert.equal(between.total, 69.5);
  assert.equal(between.remark, "B");
});

test("bands pick the highest band reached", () => {
  assert.equal(pickBand(frankvic.overallBands, 90), "EXCELLENT");
  assert.equal(pickBand(frankvic.overallBands, 89.99), "VERY GOOD");
  assert.equal(pickBand(frankvic.overallBands, 0), "VERY POOR");
});

test("equal values share a rank (1, 2, 2, 4)", () => {
  const ranks = rankValues([{ id: "a", value: 10 }, { id: "b", value: 8 }, { id: "c", value: 8 }, { id: "d", value: 5 }]);
  assert.deepEqual([...ranks.values()], [1, 2, 2, 4]);
});

// A small class worked out by hand
const subjects = [
  { subjectId: "eng", name: "ENGLISH", coefficient: 5, groupName: "ARTS", order: 1 },
  { subjectId: "mat", name: "MATHS", coefficient: 5, groupName: "SCIENCE", order: 2 },
  { subjectId: "pe", name: "PE", coefficient: 2, groupName: "OTHER", order: 3 },
];
const m = (studentId, subjectId, key, score) => ({ studentId, subjectId, key, score });
const marks = [
  m("A", "eng", "SEQ1", 14), m("A", "eng", "SEQ2", 16), m("A", "mat", "SEQ1", 10), m("A", "mat", "SEQ2", 12),
  m("A", "pe", "SEQ1", 18), m("A", "pe", "SEQ2", 18),
  m("B", "eng", "SEQ1", 12), m("B", "eng", "SEQ2", 10), m("B", "mat", "SEQ1", 14), m("B", "mat", "SEQ2", 14),
  m("B", "pe", "SEQ1", 6),
  m("C", "eng", "SEQ1", 15), m("C", "eng", "SEQ2", 15), m("C", "mat", "SEQ1", 8), m("C", "mat", "SEQ2", 9),
];
const summary = buildClassSummary({
  scheme: frankvic, assessments: term1, subjects,
  students: [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "D" }], marks,
});
const row = (id) => summary.rows.find((r) => r.studentId === id);

test("class summary: totals, average and the maximum", () => {
  assert.equal(summary.subjectMax, 20);
  assert.equal(summary.maxTotal, 240);
  assert.equal(row("A").grandTotal, 166);
  assert.equal(row("A").totalCoef, 12);
  assert.equal(row("A").average, 13.83);
  assert.equal(row("C").grandTotal, 117.5);
  assert.equal(row("C").totalCoef, 10); // PE has no marks, so its coefficient is not counted
  assert.equal(row("C").average, 11.75);
});

test("class summary: group totals", () => {
  const arts = row("A").groups.find((g) => g.name === "ARTS");
  assert.deepEqual(arts, { name: "ARTS", totalCoef: 5, totalMarks: 75, average: 15 });
  const other = row("C").groups.find((g) => g.name === "OTHER");
  assert.equal(other.average, null);
});

test("class summary: subject ranks share ties, unmarked students have none", () => {
  assert.equal(row("A").subjectResults.eng.rank, 1);
  assert.equal(row("C").subjectResults.eng.rank, 1);
  assert.equal(row("B").subjectResults.eng.rank, 3);
  assert.equal(row("B").subjectResults.mat.rank, 1);
  assert.equal(row("C").subjectResults.pe.rank, null);
  assert.equal(summary.subjects.find((s) => s.subjectId === "pe").rankedStudents, 2);
});

test("class summary: positions, passes, appreciation, honour roll", () => {
  assert.deepEqual([row("A").position, row("C").position, row("B").position], [1, 2, 3]);
  assert.equal(row("D").position, null);
  assert.equal(row("D").hasResults, false);
  assert.equal(row("A").appreciation, "AVERAGE");
  assert.equal(row("A").honourRoll, true);
  assert.equal(row("B").honourRoll, false);
  assert.equal(row("C").passedSubjects, 1);
  assert.deepEqual(row("C").weakSubjectIds, ["mat"]);
  assert.equal(row("B").passed, true);
});

test("class summary: class profile ignores students without marks", () => {
  assert.deepEqual(summary.profile, {
    studentsWithResults: 3, average: 12.33, highest: 13.83, lowest: 11.42, percentPassed: 100,
  });
});

test("equal averages share a position", () => {
  const s = buildClassSummary({
    scheme: frankvic, assessments: term1, subjects: [subjects[0]],
    students: [{ id: "x" }, { id: "y" }, { id: "z" }],
    marks: [m("x", "eng", "SEQ1", 10), m("y", "eng", "SEQ1", 10), m("z", "eng", "SEQ1", 5)],
  });
  assert.deepEqual(s.rows.map((r) => r.position), [1, 1, 3]);
});

// The real Frankvic card (Report_Card_Template_1_2026, all three term sheets): the remark is read
// from the subject TOTAL, with thresholds 80/70/60/50 for coefficient 5 but 54/42/36/30 for
// coefficient 3 and 36/28/24/20 for coefficient 2, so only CVWA differs (90% instead of 80%).
test("Frankvic remarks follow the card per coefficient", () => {
  const remark = (coefficient, average) =>
    computeSubject({ scheme: frankvic, assessments: term1, scores: { SEQ1: average, SEQ2: average }, coefficient }).remark;

  // coefficient 5 (total /100): CVWA from 80, i.e. average 16
  assert.equal(remark(5, 16), "CVWA");
  assert.equal(remark(5, 15.9), "CWA");
  assert.equal(remark(5, 14), "CWA");
  assert.equal(remark(5, 12), "CA");
  assert.equal(remark(5, 10), "CAA");
  assert.equal(remark(5, 9.9), "CNA");

  // coefficient 3 (total /60): CVWA from 54, i.e. average 18; the rest as for coefficient 5
  assert.equal(remark(3, 18), "CVWA");
  assert.equal(remark(3, 17.9), "CWA");
  assert.equal(remark(3, 14), "CWA");
  assert.equal(remark(3, 12), "CA");
  assert.equal(remark(3, 10), "CAA");
  assert.equal(remark(3, 9), "CNA");

  // coefficient 2 (total /40): CVWA from 36, i.e. average 18
  assert.equal(remark(2, 18), "CVWA");
  assert.equal(remark(2, 17), "CWA");
  assert.equal(remark(2, 10), "CAA");
});

test("examples taken from the real sheet give the same remarks as Excel", () => {
  const card = (coefficient, a, b) => computeSubject({ scheme: frankvic, assessments: term1, scores: { SEQ1: a, SEQ2: b }, coefficient });
  assert.equal(card(5, 14, 14).remark, "CWA"); // 1st term ENGLISH LANGUAGE, total 70
  assert.equal(card(3, 10, 15).remark, "CA"); // LITERATURE, total 37.5
  assert.equal(card(5, 10, 13).remark, "CAA"); // FRENCH, total 57.5
  assert.equal(card(3, 15, 14).remark, "CWA"); // HISTORY, total 43.5
  assert.equal(card(5, 3, 11).remark, "CNA"); // MATHEMATICS, total 35
  assert.equal(card(2, 17, 17).remark, "CWA"); // MANUAL LABOUR, total 34 (below 36)
  const third = activeAssessments(frankvic.assessments, "Third Term");
  assert.equal(computeSubject({ scheme: frankvic, assessments: third, scores: { SEQ5: 16, SEQ6: 17 }, coefficient: 5 }).remark, "CVWA"); // MATHEMATICS, total 82.5
  assert.equal(computeSubject({ scheme: frankvic, assessments: third, scores: { SEQ5: 18, SEQ6: 18 }, coefficient: 2 }).remark, "CVWA"); // BUSINESS MATHS, total 36
});

test("rules are checked in order, a missing rule list falls back to subjectBands", () => {
  assert.equal(bandsForCoefficient(caExam, 3), caExam.subjectBands);
  assert.equal(bandsForCoefficient({ subjectBands: ["x"] }, 3).length, 1);
  const scheme = {
    subjectBands: [{ minPercent: 0, label: "DEFAULT" }],
    subjectBandRules: [
      { minCoefficient: 4, bands: [{ minPercent: 0, label: "HEAVY" }] },
      { maxCoefficient: 4, bands: [{ minPercent: 0, label: "LIGHT" }] },
    ],
  };
  assert.equal(bandsForCoefficient(scheme, 4)[0].label, "HEAVY"); // first matching rule wins
  assert.equal(bandsForCoefficient(scheme, 2)[0].label, "LIGHT");
  assert.equal(bandsForCoefficient(scheme, 9)[0].label, "HEAVY");
});
