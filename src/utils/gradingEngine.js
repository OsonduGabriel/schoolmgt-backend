// Pure grading arithmetic: no database, no Express. Everything a report card needs
// (subject figures, totals, ranks, positions, bands, class profile) is computed here so it can
// be tested alone and reused by the marks sheet, the class summary and, later, the report cards.

// Remove floating point noise so equal marks compare and rank as equal
const clean = (n) => Math.round(n * 1e6) / 1e6;
const round2 = (n) => (n === null || n === undefined ? null : Number(clean(n).toFixed(2)));

// Assessments used in a term: those for every term (term null) and those set for this term
export function activeAssessments(assessments, term) {
  return assessments
    .filter((a) => !a.term || a.term === term)
    .sort((a, b) => (a.order - b.order) || a.key.localeCompare(b.key));
}

// The most a subject can score before the coefficient is applied
export function subjectMax(scheme, assessments) {
  return scheme.combineMethod === "sum"
    ? assessments.reduce((sum, a) => sum + a.maxScore, 0)
    : scheme.overallMax;
}

// The label of the first band (highest first) whose minPercent the percentage reaches
export function pickBand(bands, percent) {
  const sorted = [...(bands || [])].sort((a, b) => b.minPercent - a.minPercent);
  const band = sorted.find((b) => clean(percent) >= b.minPercent);
  return band ? band.label : null;
}

// The subject bands that apply to a subject with this coefficient: the first rule of
// scheme.subjectBandRules whose coefficient range contains it, else scheme.subjectBands
export function bandsForCoefficient(scheme, coefficient = 1) {
  for (const rule of scheme.subjectBandRules || []) {
    const aboveMin = rule.minCoefficient == null || coefficient >= rule.minCoefficient;
    const belowMax = rule.maxCoefficient == null || coefficient <= rule.maxCoefficient;
    if (aboveMin && belowMax) return rule.bands;
  }
  return scheme.subjectBands;
}

// Rank values, highest first; equal values share a rank (1, 2, 2, 4).
// items: [{ id, value }] -> Map(id -> rank)
export function rankValues(items) {
  const sorted = [...items].sort((x, y) => y.value - x.value);
  const ranks = new Map();
  sorted.forEach((item, i) => {
    ranks.set(item.id, i > 0 && item.value === sorted[i - 1].value ? ranks.get(sorted[i - 1].id) : i + 1);
  });
  return ranks;
}

// One student in one subject.
// scores: { KEY: number | null | undefined }. A missing score is ignored, not counted as zero.
export function computeSubject({ scheme, assessments, scores, coefficient = 1 }) {
  const max = subjectMax(scheme, assessments);
  const given = assessments.filter((a) => typeof scores[a.key] === "number" && !Number.isNaN(scores[a.key]));

  const echoed = {};
  for (const a of assessments) echoed[a.key] = typeof scores[a.key] === "number" ? scores[a.key] : null;

  if (given.length === 0) {
    return {
      hasMarks: false, scores: echoed, average: null, total: null,
      maxTotal: round2(max * coefficient), percent: null, remark: null, passed: null,
    };
  }

  let figure;
  if (scheme.combineMethod === "sum") {
    figure = given.reduce((sum, a) => sum + scores[a.key], 0);
  } else {
    // each score scaled to overallMax, then averaged (like Excel AVERAGE: blanks are skipped)
    figure = given.reduce((sum, a) => sum + (scores[a.key] * scheme.overallMax) / a.maxScore, 0) / given.length;
  }
  figure = clean(figure);
  const total = clean(figure * coefficient);
  const percent = clean((figure / max) * 100);

  return {
    hasMarks: true,
    scores: echoed,
    average: round2(figure),
    total: round2(total),
    maxTotal: round2(max * coefficient),
    percent: round2(percent),
    remark: pickBand(bandsForCoefficient(scheme, coefficient), percent),
    passed: figure >= scheme.subjectPassMark,
    _figure: figure,
    _total: total,
  };
}

// A whole class for one term.
//   scheme       grading scheme ({ combineMethod, overallMax, passMark, subjectPassMark, honourRollMin, bands })
//   assessments  the assessments active in this term
//   subjects     [{ subjectId, name, code, coefficient, groupName, order }]
//   students     [{ id }]
//   marks        [{ studentId, subjectId, key, score }]
export function buildClassSummary({ scheme, assessments, subjects, students, marks }) {
  const max = subjectMax(scheme, assessments);

  // scores[studentId][subjectId][key]
  const scoreMap = new Map();
  for (const m of marks) {
    if (!scoreMap.has(m.studentId)) scoreMap.set(m.studentId, new Map());
    const bySubject = scoreMap.get(m.studentId);
    if (!bySubject.has(m.subjectId)) bySubject.set(m.subjectId, {});
    bySubject.get(m.subjectId)[m.key] = m.score;
  }

  const orderedSubjects = [...subjects].sort(
    (a, b) => (a.order - b.order) || String(a.name).localeCompare(String(b.name))
  );

  // groups in order of first appearance
  const groupNames = [];
  for (const s of orderedSubjects) {
    const g = s.groupName || "";
    if (!groupNames.includes(g)) groupNames.push(g);
  }

  const maxTotalAll = clean(orderedSubjects.reduce((sum, s) => sum + max * s.coefficient, 0));
  const totalCoefAll = clean(orderedSubjects.reduce((sum, s) => sum + s.coefficient, 0));

  // 1. each student in each subject
  const rows = students.map((student) => {
    const subjectResults = {};
    for (const s of orderedSubjects) {
      const scores = scoreMap.get(student.id)?.get(s.subjectId) || {};
      subjectResults[s.subjectId] = computeSubject({ scheme, assessments, scores, coefficient: s.coefficient });
    }
    return { studentId: student.id, subjectResults };
  });

  // 2. subject ranks (by subject total; coefficient is the same for everyone in a subject)
  const rankedCounts = {};
  for (const s of orderedSubjects) {
    const items = rows
      .filter((r) => r.subjectResults[s.subjectId].hasMarks)
      .map((r) => ({ id: r.studentId, value: r.subjectResults[s.subjectId]._total }));
    const ranks = rankValues(items);
    rankedCounts[s.subjectId] = items.length;
    for (const r of rows) {
      const res = r.subjectResults[s.subjectId];
      res.rank = res.hasMarks ? ranks.get(r.studentId) : null;
    }
  }

  // 3. group totals, grand total, average, pass, appreciation
  for (const r of rows) {
    const marked = orderedSubjects.filter((s) => r.subjectResults[s.subjectId].hasMarks);

    r.groups = groupNames.map((name) => {
      const inGroup = marked.filter((s) => (s.groupName || "") === name);
      const totalCoef = clean(inGroup.reduce((sum, s) => sum + s.coefficient, 0));
      const totalMarks = clean(inGroup.reduce((sum, s) => sum + r.subjectResults[s.subjectId]._total, 0));
      return {
        name,
        totalCoef: round2(totalCoef),
        totalMarks: round2(totalMarks),
        average: totalCoef > 0 ? round2(totalMarks / totalCoef) : null,
      };
    });

    r.hasResults = marked.length > 0;
    r.subjectCount = marked.length;
    r.totalCoef = round2(marked.reduce((sum, s) => sum + s.coefficient, 0));
    r.grandTotal = r.hasResults ? round2(marked.reduce((sum, s) => sum + r.subjectResults[s.subjectId]._total, 0)) : null;
    r._average = r.hasResults ? clean(clean(marked.reduce((sum, s) => sum + r.subjectResults[s.subjectId]._total, 0)) / clean(marked.reduce((sum, s) => sum + s.coefficient, 0))) : null;
    r.average = round2(r._average);
    r.percent = r.hasResults ? round2((r._average / max) * 100) : null;
    r.passedSubjects = marked.filter((s) => r.subjectResults[s.subjectId].passed).length;
    r.weakSubjectIds = marked.filter((s) => !r.subjectResults[s.subjectId].passed).map((s) => s.subjectId);
    r.passed = r.hasResults ? r._average >= scheme.passMark : null;
    r.appreciation = r.hasResults ? pickBand(scheme.overallBands, r.percent) : null;
    r.honourRoll = r.hasResults ? scheme.honourRollMin != null && r._average >= scheme.honourRollMin : null;
  }

  // 4. positions (equal averages share a position)
  const positions = rankValues(rows.filter((r) => r.hasResults).map((r) => ({ id: r.studentId, value: r._average })));
  for (const r of rows) r.position = r.hasResults ? positions.get(r.studentId) : null;

  // 5. class profile
  const withResults = rows.filter((r) => r.hasResults);
  const averages = withResults.map((r) => r._average);
  const profile = {
    studentsWithResults: withResults.length,
    average: averages.length ? round2(averages.reduce((a, b) => a + b, 0) / averages.length) : null,
    highest: averages.length ? round2(Math.max(...averages)) : null,
    lowest: averages.length ? round2(Math.min(...averages)) : null,
    percentPassed: withResults.length
      ? round2((withResults.filter((r) => r.passed).length / withResults.length) * 100)
      : null,
  };

  // strip private fields
  for (const r of rows) {
    delete r._average;
    for (const res of Object.values(r.subjectResults)) {
      delete res._figure;
      delete res._total;
    }
  }

  return {
    subjectMax: round2(max),
    maxTotal: round2(maxTotalAll),
    totalCoef: round2(totalCoefAll),
    subjects: orderedSubjects.map((s) => ({ ...s, groupName: s.groupName || "", rankedStudents: rankedCounts[s.subjectId] })),
    groups: groupNames,
    rows,
    profile,
  };
}
