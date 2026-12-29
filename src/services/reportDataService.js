import { getAnnual } from "./annualService.js";
import { historyOf } from "./rosterService.js";
import { Op } from "sequelize";
import { Student, SchoolClass, School, ReportRemark, TermDetail, TeachingAssignment, Teacher, User, StudentConduct, ClassHistory } from "../models/index.js";
import { getScheme } from "./gradingService.js";
import { getClassSummary } from "./markService.js";
import { buildStudentReportData } from "../utils/reportData.js";

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// School is not tenant scoped, so it is looked up by the id of the student's school
async function schoolInfo(schoolId) {
  const school = schoolId ? await School.findByPk(schoolId, { attributes: ["name", "address", "phone", "email", "motto"] }) : null;
  return school ? { name: school.name, address: school.address, phone: school.phone, email: school.email, motto: school.motto } : null;
}

// Teachers of each subject in the class (co-teachers all listed)
export async function teachersOfClass(classId) {
  const assignments = await TeachingAssignment.findAll({
    where: { classId },
    include: [{ model: Teacher, as: "teacher", attributes: ["id"], include: [{ model: User, attributes: ["firstName", "lastName"] }] }],
    order: [["createdAt", "ASC"]],
  });
  const bySubject = new Map();
  for (const a of assignments) {
    const u = a.teacher?.User;
    if (!u) continue;
    if (!bySubject.has(a.subjectId)) bySubject.set(a.subjectId, []);
    const name = `${u.firstName} ${u.lastName}`;
    if (!bySubject.get(a.subjectId).includes(name)) bySubject.get(a.subjectId).push(name);
  }
  return bySubject;
}

const classLabel = (c) => (c ? [c.name, c.arm].filter(Boolean).join(" ") : null);

export async function classMasterName(classMasterId) {
  if (!classMasterId) return null;
  const teacher = await Teacher.findByPk(classMasterId, { attributes: ["id"], include: [{ model: User, attributes: ["firstName", "lastName"] }] });
  return teacher?.User ? `${teacher.User.firstName} ${teacher.User.lastName}` : null;
}

// the student as they were in a closed year (the repeater flag changes at promotion)
const asOf = (student, past) => (past ? { ...student.get({ plain: true }), repeater: past.repeater } : student);

// One student's full report-card data for a term
export async function getStudentReportData(studentId, term, session) {
  const student = await Student.findByPk(studentId, { include: [{ model: SchoolClass, attributes: ["id", "name", "arm", "classMasterId"] }] });
  if (!student) throw httpError("Student not found.", 404);
  // a closed year is read from the record made at promotion
  const past = await historyOf(studentId, session);
  const classId = past?.classId ?? student.classId;
  if (!classId) throw httpError("This student is not in a class yet.", 409);
  const schoolClass = past ? await SchoolClass.findByPk(classId) : student.SchoolClass;

  const summary = await getClassSummary({ classId, term, session });
  const row = summary.rows.find((r) => r.studentId === student.id);
  if (!row) throw httpError("Student not found in the class.", 404);

  const [scheme, school, teachersBySubject, remarks, termDetail, conduct, classMaster] = await Promise.all([
    getScheme(),
    schoolInfo(student.schoolId),
    teachersOfClass(classId),
    ReportRemark.findOne({ where: { studentId, term, session } }),
    TermDetail.findOne({ where: { term, session } }),
    StudentConduct.findOne({ where: { studentId, term, session } }),
    past ? past.classMasterName : classMasterName(student.SchoolClass?.classMasterId),
  ]);

  return buildStudentReportData({
    school, student: asOf(student, past), className: classLabel(schoolClass), term, session,
    scheme, summary, row, teachersBySubject, remarks, termDetail, conduct, classMaster,
    annual: term === "Third Term" ? await getAnnual({ classId, session }) : null,
  });
}

// Every student of a class, ordered by position (students without marks last, by name), for a batch print
export async function getClassReportData(classId, term, session) {
  const schoolClass = await SchoolClass.findByPk(classId);
  if (!schoolClass) throw httpError("Class not found.", 404);

  const summary = await getClassSummary({ classId, term, session });
  const studentIds = summary.rows.map((r) => r.studentId);
  const students = studentIds.length ? await Student.findAll({ where: { id: { [Op.in]: studentIds } } }) : [];
  const studentById = new Map(students.map((s) => [s.id, s]));

  const [scheme, school, teachersBySubject, remarkRows, termDetail, conductRows, classMaster] = await Promise.all([
    getScheme(),
    schoolInfo(schoolClass.schoolId),
    teachersOfClass(classId),
    studentIds.length ? ReportRemark.findAll({ where: { term, session, studentId: { [Op.in]: studentIds } } }) : [],
    TermDetail.findOne({ where: { term, session } }),
    studentIds.length ? StudentConduct.findAll({ where: { term, session, studentId: { [Op.in]: studentIds } } }) : [],
    classMasterName(schoolClass.classMasterId),
  ]);
  const history = studentIds.length ? await ClassHistory.findAll({ where: { session, classId, studentId: { [Op.in]: studentIds } } }) : [];
  const pastById = new Map(history.map((h) => [h.studentId, h]));
  const conductById = new Map(conductRows.map((r) => [r.studentId, r]));
  const remarksById = new Map(remarkRows.map((r) => [r.studentId, r]));

  const annual = term === "Third Term" ? await getAnnual({ classId, session }) : null;
  const cards = summary.rows.map((row) =>
    buildStudentReportData({
      school, student: asOf(studentById.get(row.studentId), pastById.get(row.studentId)), className: classLabel(schoolClass), term, session,
      scheme, summary, row, teachersBySubject, remarks: remarksById.get(row.studentId), termDetail, conduct: conductById.get(row.studentId),
      classMaster: history.length ? history[0].classMasterName : classMaster, annual,
    })
  );

  return {
    class: { id: schoolClass.id, name: schoolClass.name, arm: schoolClass.arm },
    term,
    session,
    configured: summary.configured,
    classSize: summary.classSize,
    cards,
  };
}
