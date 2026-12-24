import { rosterWhere, inRoster } from "./rosterService.js";
import { Op } from "sequelize";
import sequelize from "../config/database.js";
import { Mark, Student, Subject, SchoolClass, ClassSubject } from "../models/index.js";
import { getScheme } from "./gradingService.js";
import { assertCanHandleResults } from "./teachingAssignmentService.js";
import { activeAssessments, computeSubject, rankValues, subjectMax, buildClassSummary } from "../utils/gradingEngine.js";

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// The school's scheme and the assessments used in this term
export async function loadScheme(term) {
  const scheme = await getScheme();
  if (!scheme) throw httpError("The grading scheme is not set up yet. Choose a preset or create one first.", 409);
  const assessments = activeAssessments(scheme.assessments, term);
  if (!assessments.length) throw httpError(`No assessment is defined for ${term}.`, 409);
  return { scheme, assessments };
}

const studentInfo = (s) => ({
  id: s.id,
  firstName: s.firstName,
  lastName: s.lastName,
  admissionNumber: s.admissionNumber,
});

const byName = (a, b) => (a.lastName || "").localeCompare(b.lastName || "") || (a.firstName || "").localeCompare(b.firstName || "");

async function loadClassAndSubject(classId, subjectId) {
  const [schoolClass, subject] = await Promise.all([SchoolClass.findByPk(classId), Subject.findByPk(subjectId)]);
  if (!schoolClass) throw httpError("Class not found.", 404);
  if (!subject) throw httpError("Subject not found.", 404);
  return { schoolClass, subject };
}

// ---- Marks sheet: every student of a class with their scores in one subject --

export async function getMarksSheet({ classId, subjectId, term, session }, actor) {
  const { schoolClass, subject } = await loadClassAndSubject(classId, subjectId);
  await assertCanHandleResults(actor, subjectId, classId);

  const { scheme, assessments } = await loadScheme(term);
  const classSubject = await ClassSubject.findOne({ where: { classId, subjectId } });
  const coefficient = classSubject ? classSubject.coefficient : 1;

  const students = (await Student.findAll({ where: await rosterWhere(classId, session) })).sort(byName);
  const marks = students.length
    ? await Mark.findAll({
        where: { subjectId, term, session, studentId: { [Op.in]: students.map((s) => s.id) } },
      })
    : [];

  const keyById = new Map(assessments.map((a) => [a.id, a.key]));
  const scoresOf = new Map();
  for (const m of marks) {
    const key = keyById.get(m.assessmentId);
    if (!key) continue;
    if (!scoresOf.has(m.studentId)) scoresOf.set(m.studentId, {});
    scoresOf.get(m.studentId)[key] = m.score;
  }

  const rows = students.map((student) => ({
    student: studentInfo(student),
    ...computeSubject({ scheme, assessments, scores: scoresOf.get(student.id) || {}, coefficient }),
  }));

  // rank within this subject (by total), equal totals share a rank
  const ranks = rankValues(rows.filter((r) => r.hasMarks).map((r) => ({ id: r.student.id, value: r.total })));
  for (const r of rows) r.rank = r.hasMarks ? ranks.get(r.student.id) : null;

  return {
    class: { id: schoolClass.id, name: schoolClass.name, arm: schoolClass.arm },
    subject: {
      id: subject.id,
      name: subject.name,
      code: subject.code,
      coefficient,
      groupName: classSubject?.groupName || null,
    },
    term,
    session,
    combineMethod: scheme.combineMethod,
    subjectMax: subjectMax(scheme, assessments),
    assessments: assessments.map((a) => ({ id: a.id, key: a.key, label: a.label, maxScore: a.maxScore })),
    rows,
  };
}

// ---- Save marks -----------------------------------------------------------
// records: [{ studentId, scores: { KEY: number | null | "" } }]
// A number saves, null or "" removes that score. Nothing is saved when any record is invalid.

export async function saveMarksBulk({ classId, subjectId, term, session, records }, actor) {
  await loadClassAndSubject(classId, subjectId);
  await assertCanHandleResults(actor, subjectId, classId);

  const { assessments } = await loadScheme(term);
  const byKey = new Map(assessments.map((a) => [a.key, a]));

  // last record per student wins; last value per key wins
  const wanted = new Map();
  for (const rec of records) {
    const current = wanted.get(rec.studentId) || {};
    for (const [rawKey, value] of Object.entries(rec.scores || {})) {
      const key = rawKey.toUpperCase();
      const assessment = byKey.get(key);
      if (!assessment) throw httpError(`${rawKey} is not an assessment of ${term}.`, 400);

      if (value === null || value === "" || value === undefined) {
        current[key] = null;
        continue;
      }
      const score = Number(value);
      if (!Number.isFinite(score) || score < 0 || score > assessment.maxScore) {
        throw httpError(`${key} must be a number from 0 to ${assessment.maxScore}.`, 400);
      }
      current[key] = score;
    }
    wanted.set(rec.studentId, current);
  }

  const studentIds = [...wanted.keys()];
  const inClass = await Student.count({ where: await inRoster(classId, session, studentIds) });
  if (inClass !== studentIds.length) throw httpError("Every student must belong to the selected class.", 400);

  const existing = await Mark.findAll({
    where: { subjectId, term, session, studentId: { [Op.in]: studentIds }, assessmentId: { [Op.in]: assessments.map((a) => a.id) } },
  });
  const existingAt = new Map(existing.map((m) => [`${m.studentId}:${m.assessmentId}`, m]));

  const counts = { created: 0, updated: 0, unchanged: 0, cleared: 0 };

  await sequelize.transaction(async (transaction) => {
    for (const [studentId, scores] of wanted) {
      for (const [key, score] of Object.entries(scores)) {
        const assessment = byKey.get(key);
        const current = existingAt.get(`${studentId}:${assessment.id}`);

        if (score === null) {
          if (current) {
            await current.destroy({ transaction });
            counts.cleared += 1;
          }
        } else if (!current) {
          await Mark.create({ classId, studentId, subjectId, assessmentId: assessment.id, term, session, score }, { transaction });
          counts.created += 1;
        } else if (current.score !== score) {
          await current.update({ score }, { transaction });
          counts.updated += 1;
        } else {
          counts.unchanged += 1;
        }
      }
    }
  });

  return counts;
}

// ---- Class summary (admin): the full term calculation for a class ---------

export async function getClassSummary({ classId, term, session }) {
  const schoolClass = await SchoolClass.findByPk(classId);
  if (!schoolClass) throw httpError("Class not found.", 404);

  const { scheme, assessments } = await loadScheme(term);
  const students = (await Student.findAll({ where: await rosterWhere(classId, session) })).sort(byName);
  const studentIds = students.map((s) => s.id);

  const keyById = new Map(assessments.map((a) => [a.id, a.key]));
  const markRows = studentIds.length
    ? await Mark.findAll({ where: { term, session, studentId: { [Op.in]: studentIds }, assessmentId: { [Op.in]: assessments.map((a) => a.id) } } })
    : [];
  const marks = markRows.map((m) => ({ studentId: m.studentId, subjectId: m.subjectId, key: keyById.get(m.assessmentId), score: m.score }));

  // The class's own subject list; before one is set up, every subject that has marks counts once.
  const classSubjects = await ClassSubject.findAll({ where: { classId }, include: [{ model: Subject, as: "subject" }] });
  const configured = classSubjects.length > 0;
  let subjects;
  if (configured) {
    subjects = classSubjects.map((cs) => ({
      subjectId: cs.subjectId, name: cs.subject.name, code: cs.subject.code,
      coefficient: cs.coefficient, groupName: cs.groupName, order: cs.order,
    }));
  } else {
    const ids = [...new Set(marks.map((m) => m.subjectId))];
    const found = ids.length ? await Subject.findAll({ where: { id: { [Op.in]: ids } } }) : [];
    subjects = found.map((s, i) => ({ subjectId: s.id, name: s.name, code: s.code, coefficient: 1, groupName: null, order: i }));
  }

  const summary = buildClassSummary({ scheme, assessments, subjects, students: students.map((s) => ({ id: s.id })), marks });

  const studentById = new Map(students.map((s) => [s.id, s]));
  summary.rows = summary.rows
    .map((r) => ({ student: studentInfo(studentById.get(r.studentId)), ...r }))
    .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || byName(a.student, b.student));

  return {
    class: { id: schoolClass.id, name: schoolClass.name, arm: schoolClass.arm },
    term,
    session,
    configured,
    scheme: {
      name: scheme.name, combineMethod: scheme.combineMethod, passMark: scheme.passMark,
      subjectPassMark: scheme.subjectPassMark, honourRollMin: scheme.honourRollMin,
    },
    assessments: assessments.map((a) => ({ id: a.id, key: a.key, label: a.label, maxScore: a.maxScore })),
    classSize: students.length,
    ...summary,
  };
}
