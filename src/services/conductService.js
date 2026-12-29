import { getAnnual } from "./annualService.js";
import { rosterWhere, inRoster } from "./rosterService.js";
import { SchoolClass, Student, StudentConduct, Teacher, User } from "../models/index.js";
import sequelize from "../config/database.js";

// Discipline and attendance on the report card. An admin may use every class,
// a teacher only the classes where they are the class master.

export const NUMBER_FIELDS = ["absences", "lateness", "suspension"];
export const TEXT_FIELDS = ["punishment", "dismissal"];
const FIELDS = [...TEXT_FIELDS, ...NUMBER_FIELDS];

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

const classShape = (c) => ({ id: c.id, name: c.name, arm: c.arm });

export async function getConductClasses(actor) {
  let where = {};
  if (actor.role !== "admin") {
    const teacher = await Teacher.findOne({ where: { userId: actor.id }, attributes: ["id"] });
    if (!teacher) return [];
    where = { classMasterId: teacher.id };
  }
  const classes = await SchoolClass.findAll({ where, order: [["name", "ASC"], ["arm", "ASC"]] });
  return classes.map(classShape);
}

export async function loadClass(actor, classId) {
  const schoolClass = await SchoolClass.findByPk(classId);
  if (!schoolClass) throw httpError("Class not found.", 404);
  if (actor.role !== "admin") {
    const teacher = await Teacher.findOne({ where: { userId: actor.id }, attributes: ["id"] });
    if (!teacher || schoolClass.classMasterId !== teacher.id) {
      throw httpError("Only the class master of this class or an administrator can do this.", 403);
    }
  }
  return schoolClass;
}

export async function getConductSheet({ classId, term, session }, actor) {
  const schoolClass = await loadClass(actor, classId);
  const students = await Student.findAll({
    where: await rosterWhere(classId, session),
    attributes: ["id", "firstName", "lastName", "admissionNumber"],
    order: [["lastName", "ASC"], ["firstName", "ASC"]],
  });
  const saved = students.length
    ? await StudentConduct.findAll({ where: { term, session, studentId: students.map((s) => s.id) } })
    : [];
  const byStudent = new Map(saved.map((r) => [r.studentId, r]));

  const annual = term === "Third Term" ? await getAnnual({ classId, session }) : null;

  return {
    class: classShape(schoolClass),
    term,
    session,
    annual: Boolean(annual),
    rows: students.map((s) => ({
      student: { id: s.id, firstName: s.firstName, lastName: s.lastName, admissionNumber: s.admissionNumber },
      ...Object.fromEntries(FIELDS.map((f) => [f, byStudent.get(s.id)?.[f] ?? null])),
      ...(annual ? {
        annualAverage: annual.students.get(s.id)?.average ?? null,
        passed: annual.students.get(s.id)?.passed ?? null,
        promotionGranted: byStudent.get(s.id)?.promotionGranted ?? false,
      } : {}),
    })),
  };
}

const clean = (value) => (value === null || String(value).trim() === "" ? null : String(value).trim());

// records: [{ studentId, punishment?, absences?, lateness?, suspension?, dismissal? }]
// A field that is left out is not changed; null or "" clears it. All or nothing.
export async function saveConduct({ classId, term, session, records }, actor) {
  await loadClass(actor, classId);

  const latest = new Map(records.map((r) => [r.studentId, r]));
  const wanted = [...latest.values()];
  const students = await Student.findAll({ where: await inRoster(classId, session, [...latest.keys()]), attributes: ["id"] });
  if (students.length !== wanted.length) {
    throw httpError("One or more students were not found in this class.", 400);
  }

  let saved = 0;
  try {
    await sequelize.transaction(async (transaction) => {
      for (const record of wanted) {
        const changes = {};
        for (const field of FIELDS) {
          if (record[field] === undefined) continue;
          const value = clean(record[field]);
          changes[field] = value !== null && NUMBER_FIELDS.includes(field) ? Number(value) : value;
        }
        if (term === "Third Term" && typeof record.promotionGranted === "boolean") changes.promotionGranted = record.promotionGranted;
        if (Object.keys(changes).length === 0) continue;

        const existing = await StudentConduct.findOne({ where: { studentId: record.studentId, term, session }, transaction });
        if (existing) await existing.update(changes, { transaction });
        else await StudentConduct.create({ studentId: record.studentId, term, session, ...changes }, { transaction });
        saved++;
      }
    });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      throw httpError("These records were just saved by someone else. Reload and try again.", 409);
    }
    throw error;
  }
  return { saved };
}
