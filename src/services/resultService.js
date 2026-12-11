import { Op } from "sequelize";
import { Result, Student, Subject, SchoolClass } from "../models/index.js";
import sequelize from "../config/database.js";
import { calculateGrade } from "../utils/calculateGrade.js";
import { sendResultNotification } from "./emailService.js";
import { assertCanHandleResults } from "./teachingAssignmentService.js";

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// Record a student's result
export async function recordResult(resultData, actor) {
  const { studentId, subjectId, term, session, caScore, examScore } = resultData;

  const student = await Student.findByPk(studentId);

  if (!student) {
    const error = new Error("Student not found.");
    error.statusCode = 404;
    throw error;
  }

  const subject = await Subject.findByPk(subjectId);

  if (!subject) {
    const error = new Error("Subject not found.");
    error.statusCode = 404;
    throw error;
  }

  // Teachers may only record marks for subjects and classes they are assigned to
  await assertCanHandleResults(actor, subjectId, student.classId);

  const existingResult = await Result.findOne({
    where: { studentId, subjectId, term, session }
  });

  if (existingResult) {
    const error = new Error("A result already exists for this student, subject, term and session.");
    error.statusCode = 409;
    throw error;
  }

  const { totalScore, grade, remark } = calculateGrade(caScore, examScore);

  return await Result.create({
    studentId,
    subjectId,
    term,
    session,
    caScore,
    examScore,
    totalScore,
    grade,
    remark
  });
}

// Get a result by ID
export async function getResultById(id) {
  const result = await Result.findByPk(id, {
    include: [
      {
        model: Student,
        attributes: ["id", "firstName", "lastName", "admissionNumber", "email", "classId"]
      },
      {
        model: Subject,
        attributes: ["id", "name", "code"]
      }
    ]
  });

  if (!result) {
    const error = new Error("Result not found.");
    error.statusCode = 404;
    throw error;
  }

  return result;
}

// Update a result
export async function updateResult(id, updatedData, actor) {
  const result = await getResultById(id);

  // Teachers may only change marks for subjects and classes they are assigned to
  await assertCanHandleResults(actor, result.subjectId, result.Student.classId);

  const nextCaScore = updatedData.caScore ?? result.caScore;
  const nextExamScore = updatedData.examScore ?? result.examScore;

  const { totalScore, grade, remark } = calculateGrade(nextCaScore, nextExamScore);

  await result.update({
    caScore: nextCaScore,
    examScore: nextExamScore,
    totalScore,
    grade,
    remark
  });

  return result;
}

// Delete a result
export async function deleteResult(id) {
  const result = await getResultById(id);

  await result.destroy();
}

// Get a student's transcript
export async function getStudentTranscript(studentId) {
  const student = await Student.findByPk(studentId);

  if (!student) {
    const error = new Error("Student not found.");
    error.statusCode = 404;
    throw error;
  }

  const results = await Result.findAll({
    where: { studentId },
    include: [{
      model: Subject,
      attributes: ["name", "code"]
    }],
    order: [["session", "ASC"], ["term", "ASC"]]
  });

  return {
    student: {
      id: student.id,
      name: `${student.firstName} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      email: student.email
    },
    results
  };
}

// Generate a student's report card
export async function generateReportCard(studentId, term, session, options = {}) {
  const { notify = false } = options;

  const student = await Student.findByPk(studentId);

  if (!student) {
    const error = new Error("Student not found.");
    error.statusCode = 404;
    throw error;
  }

  const results = await Result.findAll({
    where: { studentId, term, session },
    include: [{
      model: Subject,
      attributes: ["name", "code"]
    }],
    order: [["createdAt", "ASC"]]
  });

  if (results.length === 0) {
    const error = new Error("No results found for this student in the selected term and session.");
    error.statusCode = 404;
    throw error;
  }

  const totalScore = results.reduce((sum, result) => sum + result.totalScore, 0);
  const average = Number((totalScore / results.length).toFixed(2));

  const reportCard = {
    student: {
      id: student.id,
      name: `${student.firstName} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      email: student.email
    },
    term,
    session,
    subjects: results.map(result => ({
      name: result.Subject.name,
      code: result.Subject.code,
      caScore: result.caScore,
      examScore: result.examScore,
      totalScore: result.totalScore,
      grade: result.grade,
      remark: result.remark
    })),
    average,
    subjectCount: results.length
  };

  if (notify) {
    if (!student.email) {
      throw httpError("This student has no email address, so the report card cannot be emailed.", 400);
    }
    await sendResultNotification({
      to: student.email,
      studentName: `${student.firstName} ${student.lastName}`,
      term,
      session,
      subjects: reportCard.subjects
    });
  }

  return reportCard;
}

const TERMS = ["First Term", "Second Term", "Third Term"];

async function loadClassAndSubject(classId, subjectId) {
  const schoolClass = await SchoolClass.findByPk(classId);
  if (!schoolClass) throw httpError("Class not found.", 404);

  if (!subjectId) return { schoolClass, subject: null };

  const subject = await Subject.findByPk(subjectId);
  if (!subject) throw httpError("Subject not found.", 404);
  return { schoolClass, subject };
}

const resultFields = (r) =>
  r ? { id: r.id, caScore: r.caScore, examScore: r.examScore, totalScore: r.totalScore, grade: r.grade, remark: r.remark } : null;

// The marks-entry sheet: every student of a class with their mark for one subject, term and session
// (result is null until a mark has been entered). Admin: any class and subject. Teacher: only
// the subjects and classes they are assigned to.
export async function getMarksSheet({ classId, subjectId, term, session }, actor) {
  const { schoolClass, subject } = await loadClassAndSubject(classId, subjectId);
  await assertCanHandleResults(actor, subjectId, classId);

  const students = await Student.findAll({
    where: { classId },
    attributes: ["id", "firstName", "lastName", "admissionNumber"],
    order: [["lastName", "ASC"], ["firstName", "ASC"]],
  });

  const results = students.length
    ? await Result.findAll({ where: { subjectId, term, session, studentId: students.map((s) => s.id) } })
    : [];
  const byStudent = Object.fromEntries(results.map((r) => [r.studentId, r]));

  return {
    class: { id: schoolClass.id, name: schoolClass.name, arm: schoolClass.arm },
    subject: { id: subject.id, name: subject.name, code: subject.code },
    term,
    session,
    rows: students.map((s) => ({
      student: { id: s.id, firstName: s.firstName, lastName: s.lastName, admissionNumber: s.admissionNumber },
      result: resultFields(byStudent[s.id]),
    })),
  };
}

// Save the marks of one subject for (part of) a class in one go, all or nothing.
// records: [{ studentId, caScore, examScore }]. Creates missing results and updates changed ones;
// the total, grade and remark always come from calculateGrade.
export async function saveMarksBulk({ classId, subjectId, term, session, records }, actor) {
  await loadClassAndSubject(classId, subjectId);
  await assertCanHandleResults(actor, subjectId, classId);

  // A student listed twice: the last entry wins
  const latest = new Map();
  for (const record of records) latest.set(record.studentId, record);
  const wanted = [...latest.values()];

  const students = await Student.findAll({ where: { id: wanted.map((r) => r.studentId), classId }, attributes: ["id"] });
  if (students.length !== wanted.length) {
    throw httpError("One or more students were not found in this class.", 400);
  }

  let created = 0, updated = 0, unchanged = 0;

  try {
    await sequelize.transaction(async (transaction) => {
      for (const record of wanted) {
        const ca = Number(record.caScore);
        const exam = Number(record.examScore);
        const existing = await Result.findOne({
          where: { studentId: record.studentId, subjectId, term, session },
          transaction,
        });
        const { totalScore, grade, remark } = calculateGrade(ca, exam);

        if (!existing) {
          await Result.create(
            { studentId: record.studentId, subjectId, term, session, caScore: ca, examScore: exam, totalScore, grade, remark },
            { transaction }
          );
          created++;
        } else if (existing.caScore !== ca || existing.examScore !== exam) {
          await existing.update({ caScore: ca, examScore: exam, totalScore, grade, remark }, { transaction });
          updated++;
        } else {
          unchanged++;
        }
      }
    });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      throw httpError("These marks were just saved by someone else. Reload and try again.", 409);
    }
    throw error;
  }

  return { created, updated, unchanged };
}

// Class results for one term and session: one row per student with the total and grade of every
// subject, the overall total, the average and the position in the class (admin only).
export async function getClassSummary({ classId, term, session }) {
  const { schoolClass } = await loadClassAndSubject(classId);

  const students = await Student.findAll({
    where: { classId },
    attributes: ["id", "firstName", "lastName", "admissionNumber"],
    order: [["lastName", "ASC"], ["firstName", "ASC"]],
  });

  const results = students.length
    ? await Result.findAll({
        where: { term, session, studentId: { [Op.in]: students.map((s) => s.id) } },
        include: [{ model: Subject, attributes: ["id", "name", "code"] }],
      })
    : [];

  const subjectMap = new Map();
  for (const r of results) subjectMap.set(r.Subject.id, { id: r.Subject.id, name: r.Subject.name, code: r.Subject.code });
  const subjects = [...subjectMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  const rows = students.map((s) => {
    const mine = results.filter((r) => r.studentId === s.id);
    const scores = Object.fromEntries(mine.map((r) => [r.subjectId, { totalScore: r.totalScore, grade: r.grade }]));
    const total = mine.reduce((sum, r) => sum + r.totalScore, 0);
    return {
      student: { id: s.id, firstName: s.firstName, lastName: s.lastName, admissionNumber: s.admissionNumber },
      scores,
      subjectCount: mine.length,
      total,
      average: mine.length ? Number((total / mine.length).toFixed(2)) : null,
      position: null,
    };
  });

  // Position by average, highest first; equal averages share a position (1, 2, 2, 4)
  const ranked = rows.filter((r) => r.average !== null).sort((a, b) => b.average - a.average);
  ranked.forEach((r, i) => {
    r.position = i > 0 && r.average === ranked[i - 1].average ? ranked[i - 1].position : i + 1;
  });

  return {
    class: { id: schoolClass.id, name: schoolClass.name, arm: schoolClass.arm },
    term,
    session,
    subjects,
    rows,
  };
}

export { TERMS };
