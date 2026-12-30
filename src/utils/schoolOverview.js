// Pass and fail rates of every class and subject in one term. Pure arithmetic on class summaries.
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const rate = (part, whole) => (whole ? round2((part / whole) * 100) : null);
const mean = (sum, n) => (n ? round2(sum / n) : null);
// lowest pass rate first, then lowest average; entries without marks last
const weakestFirst = (a, b) =>
  (a.passRate ?? Infinity) - (b.passRate ?? Infinity) || (a.average ?? Infinity) - (b.average ?? Infinity);

function figures(sat, passed, total) {
  return { sat, passed, failed: sat - passed, passRate: rate(passed, sat), failRate: rate(sat - passed, sat), average: mean(total, sat) };
}

// classes: [{ summary, teachers: Map(subjectId -> [names]) }]
export function buildOverview(classes) {
  const classRows = [];
  const pairs = [];
  const bySubject = new Map();
  const school = { sat: 0, passed: 0, total: 0, students: 0 };

  for (const { summary, teachers } of classes) {
    const marked = summary.rows.filter((r) => r.hasResults);
    const passed = marked.filter((r) => r.passed).length;
    const total = marked.reduce((sum, r) => sum + r.average, 0);
    classRows.push({ class: summary.class, classSize: summary.classSize, ...figures(marked.length, passed, total) });
    school.sat += marked.length;
    school.passed += passed;
    school.total += total;
    school.students += summary.classSize;

    for (const subject of summary.subjects) {
      const results = summary.rows.map((r) => r.subjectResults[subject.subjectId]).filter((r) => r?.hasMarks);
      const ok = results.filter((r) => r.passed).length;
      const sum = results.reduce((acc, r) => acc + r.average, 0);
      pairs.push({
        class: summary.class,
        classSize: summary.classSize,
        subjectId: subject.subjectId,
        name: subject.name,
        teachers: teachers.get(subject.subjectId) || [],
        ...figures(results.length, ok, sum),
      });
      const all = bySubject.get(subject.subjectId) || { name: subject.name, classes: 0, sat: 0, passed: 0, total: 0 };
      all.classes += results.length ? 1 : 0;
      all.sat += results.length;
      all.passed += ok;
      all.total += sum;
      bySubject.set(subject.subjectId, all);
    }
  }

  return {
    school: { students: school.students, ...figures(school.sat, school.passed, school.total) },
    classes: classRows.sort(weakestFirst),
    subjects: [...bySubject]
      .map(([subjectId, s]) => ({ subjectId, name: s.name, classes: s.classes, ...figures(s.sat, s.passed, s.total) }))
      .sort(weakestFirst),
    classSubjects: pairs.sort(weakestFirst),
  };
}
