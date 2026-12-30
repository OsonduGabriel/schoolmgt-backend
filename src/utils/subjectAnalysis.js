// Per-subject performance of one class. Pure arithmetic on class summaries (no database).
import { bandsForCoefficient } from "./gradingEngine.js";

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const mean = (list) => (list.length ? round2(list.reduce((a, b) => a + b, 0) / list.length) : null);
const rate = (part, whole) => (whole ? round2((part / whole) * 100) : null);

const marksIn = (summary, subjectId) =>
  (summary?.rows || []).map((r) => ({ row: r, res: r.subjectResults[subjectId] })).filter((x) => x.res?.hasMarks);

// summaries: [{ term, summary | null }] in term order. term: the one analysed.
// genders: Map(studentId -> "Male" | "Female"). teachers: Map(subjectId -> [names]).
export function analyseSubjects({ summaries, term, scheme, genders = new Map(), teachers = new Map() }) {
  const index = summaries.findIndex((s) => s.term === term);
  const current = summaries[index].summary;

  return current.subjects.map((subject) => {
    const id = subject.subjectId;
    const marked = marksIn(current, id);
    const passed = marked.filter((x) => x.res.passed).length;
    const averages = marked.map((x) => x.res.average);

    const gender = (g) => {
      const list = marked.filter((x) => genders.get(x.row.student.id) === g);
      const ok = list.filter((x) => x.res.passed).length;
      return { sat: list.length, passed: ok, failed: list.length - ok, passRate: rate(ok, list.length), failRate: rate(list.length - ok, list.length) };
    };

    const trend = summaries.map(({ term: name, summary }) => {
      const list = marksIn(summary, id);
      const ok = list.filter((x) => x.res.passed).length;
      return { term: name, average: mean(list.map((x) => x.res.average)), passRate: rate(ok, list.length), failRate: rate(list.length - ok, list.length) };
    });
    const now = trend[index];
    const before = index > 0 ? trend[index - 1] : null;

    const bands = [...(bandsForCoefficient(scheme, subject.coefficient) || [])]
      .sort((a, b) => b.minPercent - a.minPercent)
      .map((b) => ({ label: b.label, count: marked.filter((x) => x.res.remark === b.label).length }));

    return {
      subjectId: id,
      name: subject.name,
      code: subject.code,
      groupName: subject.groupName,
      coefficient: subject.coefficient,
      teachers: teachers.get(id) || [],
      sat: marked.length,
      missing: current.rows.length - marked.length,
      average: now.average,
      highest: averages.length ? Math.max(...averages) : null,
      lowest: averages.length ? Math.min(...averages) : null,
      passed,
      failed: marked.length - passed,
      passRate: now.passRate,
      failRate: now.failRate,
      change: before && before.average !== null && now.average !== null ? round2(now.average - before.average) : null,
      male: gender("Male"),
      female: gender("Female"),
      assessments: current.assessments.map((a) => {
        const scores = marked.map((x) => x.res.scores[a.key]).filter((v) => typeof v === "number");
        return { key: a.key, maxScore: a.maxScore, entered: scores.length, average: mean(scores) };
      }),
      bands,
      trend,
      // weakest first, students without a mark last
      students: current.rows
        .map((r) => {
          const res = r.subjectResults[id];
          return {
            id: r.student.id,
            firstName: r.student.firstName,
            lastName: r.student.lastName,
            scores: res.scores,
            average: res.average,
            remark: res.remark,
            passed: res.passed,
            rank: res.rank,
          };
        })
        .sort((a, b) => (a.average ?? Infinity) - (b.average ?? Infinity) || a.lastName.localeCompare(b.lastName)),
    };
  });
}
