import { rosterWhere, inRoster, historyOf } from "./rosterService.js";
import { Op } from "sequelize";
import { rollNumber, disciplineOf } from "../utils/reportData.js";
import { classMasterName } from "./reportDataService.js";
import { schemeTerms, annualAverages } from "./transcriptService.js";
import { StudentConduct, ClassHistory } from "../models/index.js";
import { Result, Student, Subject, SchoolClass, School, ReportRemark, TeachingAssignment, Teacher, User } from "../models/index.js";
import sequelize from "../config/database.js";
import { calculateGrade, GRADE_SCALE } from "../utils/calculateGrade.js";
import { sendResultNotification } from "./emailService.js";
import { assertCanHandleResults, getAttendanceClassScope } from "./teachingAssignmentService.js";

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
  await assertCanHandleResults(actor, subjectId, (await historyOf(student.id, session))?.classId ?? student.classId);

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

const TERMS = ["First Term", "Second Term", "Third Term"];

// Marks at or above this total (out of 100) count as a pass: grade D, remark "Pass".
const PASS_MARK = 40;

const round2 = (n) => Number(n.toFixed(2));

// Rank values, highest first; equal values share a rank (1, 2, 2, 4).
// items: [{ id, value }] -> Map(id -> rank)
function rankBy(items) {
  const sorted = [...items].sort((x, y) => y.value - x.value);
  const ranks = new Map();
  sorted.forEach((item, i) => {
    ranks.set(item.id, i > 0 && item.value === sorted[i - 1].value ? ranks.get(sorted[i - 1].id) : i + 1);
  });
  return ranks;
}

// The school the student belongs to (School itself is not tenant-scoped, so look it up by id)
const schoolInfo = async (schoolId) => {
  const school = schoolId ? await School.findByPk(schoolId, { attributes: ["name", "address", "phone", "email"] }) : null;
  return school
    ? { name: school.name, address: school.address, phone: school.phone, email: school.email }
    : null;
};

// Get a student's transcript: every term of every session, with the average of each term
export async function getStudentTranscript(studentId) {
  const student = await Student.findByPk(studentId, { include: [{ model: SchoolClass, attributes: ["name", "arm"] }] });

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

  // One entry per session and term, in calendar order, subjects by name
  const groups = new Map();
  for (const r of results) {
    const key = `${r.session}|${r.term}`;
    if (!groups.has(key)) groups.set(key, { session: r.session, term: r.term, subjects: [] });
    groups.get(key).subjects.push({
      name: r.Subject.name,
      code: r.Subject.code,
      caScore: r.caScore,
      examScore: r.examScore,
      totalScore: r.totalScore,
      grade: r.grade,
      remark: r.remark,
    });
  }
  // Terms marked under the grading scheme replace any CA + Exam entry for the same term
  const fromScheme = await schemeTerms(student);
  for (const t of fromScheme) groups.delete(`${t.session}|${t.term}`);

  const earlier = [...groups.values()]
    .map((g) => {
      const total = g.subjects.reduce((sum, x) => sum + x.totalScore, 0);
      return {
        system: "ca_exam",
        ...g,
        subjects: g.subjects.sort((x, y) => x.name.localeCompare(y.name)),
        subjectCount: g.subjects.length,
        total,
        maxTotal: g.subjects.length * 100,
        average: round2(total / g.subjects.length),
        passedSubjects: g.subjects.filter((x) => x.totalScore >= PASS_MARK).length,
      };
    });
  const terms = [...fromScheme, ...earlier]
    .sort((x, y) => x.session.localeCompare(y.session) || TERMS.indexOf(x.term) - TERMS.indexOf(y.term));

  // One overall figure only when every term is on the same scale: the mean of the term averages
  // under the scheme, the mean of all subject scores under CA + Exam.
  let overallAverage = null;
  let overallOutOf = 100;
  if (fromScheme.length && !earlier.length && new Set(fromScheme.map((t) => t.outOf)).size === 1) {
    overallAverage = round2(fromScheme.reduce((sum, t) => sum + t.average, 0) / fromScheme.length);
    overallOutOf = fromScheme[0].outOf;
  } else if (!fromScheme.length && results.length) {
    overallAverage = round2(results.reduce((sum, r) => sum + r.totalScore, 0) / results.length);
  }

  return {
    student: {
      id: student.id,
      name: `${student.firstName} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      email: student.email,
      gender: student.gender,
      dateOfBirth: student.dateOfBirth,
      className: student.SchoolClass ? [student.SchoolClass.name, student.SchoolClass.arm].filter(Boolean).join(" ") : null,
    },
    school: await schoolInfo(student.schoolId),
    passMark: PASS_MARK,
    results,
    terms,
    overallAverage,
    overallOutOf,
    annual: annualAverages(fromScheme, new Set((await ClassHistory.findAll({ where: { studentId }, attributes: ["session"] })).map((h) => h.session))),
  };
}

// Generate a student's report card: the student's marks plus where they stand in their class
// (position, class size, rank in every subject, class profile), the teachers of each subject
// and the saved remarks. Everything is calculated here; the frontend only displays it.
export async function generateReportCard(studentId, term, session, options = {}) {
  const { notify = false } = options;

  const student = await Student.findByPk(studentId, { include: [{ model: SchoolClass, attributes: ["id", "name", "arm", "classMasterId"] }] });

  if (!student) {
    const error = new Error("Student not found.");
    error.statusCode = 404;
    throw error;
  }

  const results = await Result.findAll({
    where: { studentId, term, session },
    include: [{
      model: Subject,
      attributes: ["id", "name", "code"]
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

  // ---- the class the student was in that year, and everyone who was in it
  const past = await historyOf(student.id, session);
  const classId = past?.classId ?? student.classId;
  const schoolClass = past ? await SchoolClass.findByPk(classId) : student.SchoolClass;
  const classmates = await Student.findAll({ where: await rosterWhere(classId, session), attributes: ["id"] });
  const classmateIds = classmates.map((c) => c.id);
  const classResults = await Result.findAll({
    where: { term, session, studentId: { [Op.in]: classmateIds } },
    attributes: ["studentId", "subjectId", "totalScore"],
  });

  const perStudent = new Map();
  for (const r of classResults) {
    const entry = perStudent.get(r.studentId) || { total: 0, count: 0 };
    entry.total += r.totalScore;
    entry.count += 1;
    perStudent.set(r.studentId, entry);
  }
  const averages = [...perStudent.entries()].map(([id, e]) => ({ id, value: round2(e.total / e.count) }));
  const positions = rankBy(averages);

  const perSubject = new Map();
  for (const r of classResults) {
    if (!perSubject.has(r.subjectId)) perSubject.set(r.subjectId, []);
    perSubject.get(r.subjectId).push({ id: r.studentId, value: r.totalScore });
  }
  const subjectRanks = new Map([...perSubject.entries()].map(([sid, list]) => [sid, rankBy(list)]));

  const values = averages.map((a) => a.value);
  const classProfile = {
    studentsWithResults: values.length,
    average: values.length ? round2(values.reduce((x, y) => x + y, 0) / values.length) : null,
    highestAverage: values.length ? Math.max(...values) : null,
    lowestAverage: values.length ? Math.min(...values) : null,
    percentPassed: values.length ? round2((values.filter((v) => v >= PASS_MARK).length / values.length) * 100) : null,
  };

  // ---- teachers per subject in this class (co-teachers are all listed)
  const assignments = await TeachingAssignment.findAll({
    where: { classId, subjectId: { [Op.in]: results.map((r) => r.subjectId) } },
    include: [{ model: Teacher, as: "teacher", attributes: ["id"], include: [{ model: User, attributes: ["firstName", "lastName"] }] }],
    order: [["createdAt", "ASC"]],
  });
  const teachersBySubject = new Map();
  for (const a of assignments) {
    const u = a.teacher?.User;
    if (!u) continue;
    if (!teachersBySubject.has(a.subjectId)) teachersBySubject.set(a.subjectId, []);
    teachersBySubject.get(a.subjectId).push(`${u.firstName} ${u.lastName}`);
  }

  const remarks = await ReportRemark.findOne({ where: { studentId, term, session } });
  const conduct = await StudentConduct.findOne({ where: { studentId, term, session } });

  const reportCard = {
    discipline: disciplineOf(conduct),
    student: {
      id: student.id,
      rollNo: rollNumber(student.admissionNumber),
      repeater: past ? past.repeater : student.repeater,
      classMaster: past ? past.classMasterName : await classMasterName(student.SchoolClass?.classMasterId),
      name: `${student.firstName} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      email: student.email,
      gender: student.gender,
      dateOfBirth: student.dateOfBirth,
      className: schoolClass ? [schoolClass.name, schoolClass.arm].filter(Boolean).join(" ") : null,
    },
    school: await schoolInfo(student.schoolId),
    term,
    session,
    subjects: results.map(result => ({
      name: result.Subject.name,
      code: result.Subject.code,
      teachers: teachersBySubject.get(result.subjectId) || [],
      caScore: result.caScore,
      examScore: result.examScore,
      totalScore: result.totalScore,
      grade: result.grade,
      remark: result.remark,
      rank: subjectRanks.get(result.subjectId)?.get(studentId) ?? null,
      rankedStudents: perSubject.get(result.subjectId)?.length ?? 0,
    })),
    total: totalScore,
    maxTotal: results.length * 100,
    average,
    averageGrade: calculateGrade(average, 0).grade,
    averageRemark: calculateGrade(average, 0).remark,
    subjectCount: results.length,
    passMark: PASS_MARK,
    passed: average >= PASS_MARK,
    gradingScale: GRADE_SCALE,
    passedSubjects: results.filter((r) => r.totalScore >= PASS_MARK).length,
    classSize: classmateIds.length,
    position: positions.get(studentId) ?? null,
    classProfile,
    teacherRemark: remarks?.teacherRemark ?? null,
    principalRemark: remarks?.principalRemark ?? null,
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
    where: await rosterWhere(classId, session),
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

  const students = await Student.findAll({ where: await inRoster(classId, session, wanted.map((r) => r.studentId)), attributes: ["id"] });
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
    where: await rosterWhere(classId, session),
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

// ---- Report card remarks ---------------------------------------------------------------
// Admin (the principal): may write both remarks for any class.
// Teacher: may write only the teacher's remark, only for classes they teach (any subject).

async function assertCanUseClass(actor, classId) {
  const scope = await getAttendanceClassScope(actor);
  if (scope && !scope.includes(classId)) {
    throw httpError("You are not assigned to teach this class.", 403);
  }
}

// Every student of the class with the remarks saved for one term and session
export async function getRemarksSheet({ classId, term, session }, actor) {
  const { schoolClass } = await loadClassAndSubject(classId);
  await assertCanUseClass(actor, classId);

  const students = await Student.findAll({
    where: await rosterWhere(classId, session),
    attributes: ["id", "firstName", "lastName", "admissionNumber"],
    order: [["lastName", "ASC"], ["firstName", "ASC"]],
  });
  const saved = students.length
    ? await ReportRemark.findAll({ where: { term, session, studentId: students.map((s) => s.id) } })
    : [];
  const byStudent = Object.fromEntries(saved.map((r) => [r.studentId, r]));

  return {
    class: { id: schoolClass.id, name: schoolClass.name, arm: schoolClass.arm },
    term,
    session,
    rows: students.map((s) => ({
      student: { id: s.id, firstName: s.firstName, lastName: s.lastName, admissionNumber: s.admissionNumber },
      teacherRemark: byStudent[s.id]?.teacherRemark ?? "",
      principalRemark: byStudent[s.id]?.principalRemark ?? "",
    })),
  };
}

// records: [{ studentId, teacherRemark?, principalRemark? }]. A field that is left out is not
// touched; an empty text clears it. All or nothing.
export async function saveRemarksBulk({ classId, term, session, records }, actor) {
  await loadClassAndSubject(classId);
  await assertCanUseClass(actor, classId);

  if (actor.role !== "admin" && records.some((r) => r.principalRemark !== undefined)) {
    throw httpError("Only an administrator can write the principal's remark.", 403);
  }

  const latest = new Map();
  for (const record of records) latest.set(record.studentId, record);
  const wanted = [...latest.values()];

  const students = await Student.findAll({ where: await inRoster(classId, session, wanted.map((r) => r.studentId)), attributes: ["id"] });
  if (students.length !== wanted.length) {
    throw httpError("One or more students were not found in this class.", 400);
  }

  const clean = (text) => {
    const value = String(text ?? "").trim();
    return value === "" ? null : value;
  };

  let saved = 0;
  try {
    await sequelize.transaction(async (transaction) => {
      for (const record of wanted) {
        const changes = {};
        if (record.teacherRemark !== undefined) changes.teacherRemark = clean(record.teacherRemark);
        if (record.principalRemark !== undefined) changes.principalRemark = clean(record.principalRemark);
        if (Object.keys(changes).length === 0) continue;

        const existing = await ReportRemark.findOne({ where: { studentId: record.studentId, term, session }, transaction });
        if (existing) await existing.update(changes, { transaction });
        else await ReportRemark.create({ studentId: record.studentId, term, session, ...changes }, { transaction });
        saved++;
      }
    });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      throw httpError("These remarks were just saved by someone else. Reload and try again.", 409);
    }
    throw error;
  }

  return { saved };
}

export { TERMS };
