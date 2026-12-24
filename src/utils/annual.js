// Pure arithmetic of the annual result (no database).
import { rankValues, pickBand } from "./gradingEngine.js";

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// summaries: the class summary of the 1st, 2nd and 3rd term. granted: ids promoted by decision.
// The annual average is the mean of the term averages the student has (a missing term is not a zero).
export function annualResults({ summaries, scheme, granted = new Set() }) {
  const perTerm = summaries.map((s) => new Map(s.rows.map((r) => [r.studentId, r])));
  const ids = [...new Set(summaries.flatMap((s) => s.rows.map((r) => r.studentId)))];
  const students = new Map();

  for (const id of ids) {
    const terms = perTerm.map((m) => ({ average: m.get(id)?.average ?? null, position: m.get(id)?.position ?? null }));
    const have = terms.filter((t) => t.average !== null);
    const average = have.length ? round2(have.reduce((sum, t) => sum + t.average, 0) / have.length) : null;
    students.set(id, { terms, average, position: null });
  }

  const marked = [...students.entries()].filter(([, s]) => s.average !== null);
  const positions = rankValues(marked.map(([id, s]) => ({ id, value: s.average })));
  for (const [id, s] of students) {
    s.position = positions.get(id) ?? null;
    s.passed = s.average === null ? null : s.average >= scheme.passMark;
    s.granted = granted.has(id);
    // The card states the result of the average only. A student moved up by decision (granted)
    // still shows FAILED; the school writes "promoted on trial" on the card by hand.
    s.decision = s.passed === null ? null : s.passed ? "PASSED" : "FAILED";
    s.appreciation = s.average === null ? null : pickBand(scheme.overallBands, (s.average / scheme.overallMax) * 100);
  }

  const values = marked.map(([, s]) => s.average);
  const profile = {
    studentsWithResults: values.length,
    average: values.length ? round2(values.reduce((a, b) => a + b, 0) / values.length) : null,
    highest: values.length ? Math.max(...values) : null,
    lowest: values.length ? Math.min(...values) : null,
    percentPassed: values.length ? round2((values.filter((v) => v >= scheme.passMark).length / values.length) * 100) : null,
  };
  return { students, profile };
}
