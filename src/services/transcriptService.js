// Transcript terms for marks entered under the grading scheme. Each term is calculated exactly as
// the report card is (buildClassSummary), for the class the student was in at the time.
import { Op } from "sequelize";
import { Mark, Student, Subject, SchoolClass, ClassSubject } from "../models/index.js";
import { getScheme } from "./gradingService.js";
import { loadScheme } from "./markService.js";
import { buildClassSummary } from "../utils/gradingEngine.js";

const mostCommon = (values) => {
  const count = new Map();
  for (const v of values) count.set(v, (count.get(v) || 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
};

async function termRecord(student, term, session, own) {
  let loaded;
  try {
    loaded = await loadScheme(term);
  } catch (error) {
    if (error.statusCode === 409) return null; // no assessment is defined for this term any more
    throw error;
  }
  const { scheme, assessments } = loaded;
  const classId = mostCommon(own.map((m) => m.classId ?? student.classId));

  // everyone with marks for this class in this term
  const current = (await Student.findAll({ where: { classId }, attributes: ["id"] })).map((s) => s.id);
  const assessmentId = { [Op.in]: assessments.map((a) => a.id) };
  const cohort = await Mark.findAll({
    where: { term, session, assessmentId, [Op.or]: [{ classId }, { classId: null, studentId: { [Op.in]: current } }, { studentId: student.id }] },
  });

  const keyById = new Map(assessments.map((a) => [a.id, a.key]));
  const marks = cohort.map((m) => ({ studentId: m.studentId, subjectId: m.subjectId, key: keyById.get(m.assessmentId), score: m.score }));

  const [schoolClass, configured] = await Promise.all([
    SchoolClass.findByPk(classId),
    ClassSubject.findAll({ where: { classId }, include: [{ model: Subject, as: "subject" }] }),
  ]);
  let subjects = configured.map((c) => ({
    subjectId: c.subjectId, name: c.subject.name, code: c.subject.code,
    coefficient: c.coefficient, groupName: c.groupName, order: c.order,
  }));
  if (!subjects.length) {
    const found = await Subject.findAll({ where: { id: { [Op.in]: [...new Set(marks.map((m) => m.subjectId))] } } });
    subjects = found.map((s) => ({ subjectId: s.id, name: s.name, code: s.code, coefficient: 1, groupName: null, order: 0 }));
  }

  const summary = buildClassSummary({
    scheme, assessments, subjects, marks,
    students: [...new Set(marks.map((m) => m.studentId))].map((id) => ({ id })),
  });
  const row = summary.rows.find((r) => r.studentId === student.id);
  if (!row?.hasResults) return null;

  return {
    system: "scheme",
    term,
    session,
    className: schoolClass ? [schoolClass.name, schoolClass.arm].filter(Boolean).join(" ") : null,
    assessments: assessments.map((a) => ({ key: a.key, label: a.label, maxScore: a.maxScore })),
    subjects: summary.subjects
      .filter((s) => row.subjectResults[s.subjectId].hasMarks)
      .map((s) => {
        const r = row.subjectResults[s.subjectId];
        return { name: s.name, code: s.code, coefficient: s.coefficient, scores: r.scores, average: r.average, total: r.total, remark: r.remark };
      }),
    outOf: summary.subjectMax,
    totalCoef: row.totalCoef,
    total: row.grandTotal,
    average: row.average,
    position: row.position,
    ranked: summary.profile.studentsWithResults,
    subjectCount: row.subjectCount,
    passedSubjects: row.passedSubjects,
    appreciation: row.appreciation,
  };
}

export async function schemeTerms(student) {
  if (!(await getScheme())) return [];
  const marks = await Mark.findAll({ where: { studentId: student.id } });
  const groups = new Map();
  for (const m of marks) {
    const key = `${m.session}|${m.term}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  const terms = [];
  for (const own of groups.values()) {
    const record = await termRecord(student, own[0].term, own[0].session, own);
    if (record) terms.push(record);
  }
  return terms;
}

// Annual averages of finished years: the third term is marked, or the year was closed by promotion.
export function annualAverages(terms, closed = new Set()) {
  const bySession = new Map();
  for (const t of terms) bySession.set(t.session, [...(bySession.get(t.session) || []), t]);
  return [...bySession.entries()]
    .filter(([session, list]) => (closed.has(session) || list.some((t) => t.term === "Third Term")) && new Set(list.map((t) => t.outOf)).size === 1)
    .map(([session, list]) => ({ session, average: Math.round((list.reduce((sum, t) => sum + t.average, 0) / list.length) * 100) / 100, outOf: list[0].outOf }));
}
