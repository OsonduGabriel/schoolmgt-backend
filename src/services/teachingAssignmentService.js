import { TeachingAssignment, Teacher, Subject, SchoolClass, User } from "../models/index.js";
import sequelize from "../config/database.js";

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

const classLabel = (c) => [c.name, c.arm].filter(Boolean).join(" ");

// What every assignment response carries, so the frontend can show names without extra calls
const assignmentInclude = [
  {
    model: Teacher,
    as: "teacher",
    attributes: ["id", "staffId"],
    include: [{ model: User, attributes: ["id", "firstName", "lastName", "email"] }],
  },
  { model: Subject, as: "subject", attributes: ["id", "name", "code"] },
  { model: SchoolClass, as: "class", attributes: ["id", "name", "arm", "capacity"] },
];

// Give one teacher one subject in one or more classes.
// All checks run first; either every class is assigned or none is.
// A class that already has this teacher for this subject is skipped quietly.
// Other teachers may teach the same subject in the same class (co-teaching).
export async function assignInTransaction({ teacherId, subjectId, classIds }, transaction) {
  const uniqueClassIds = [...new Set(classIds || [])];
  if (uniqueClassIds.length === 0) throw httpError("Select at least one class.", 400);

  const teacher = await Teacher.findByPk(teacherId, { transaction });
  if (!teacher) throw httpError("Teacher not found.", 404);

  const subject = await Subject.findByPk(subjectId, { transaction });
  if (!subject) throw httpError("Subject not found.", 404);

  const classes = await SchoolClass.findAll({ where: { id: uniqueClassIds }, transaction });
  if (classes.length !== uniqueClassIds.length) throw httpError("One or more classes were not found.", 404);

  // Co-teaching is allowed: other teachers may already teach this subject in these classes.
  // Only classes where THIS teacher already has the subject are skipped.
  const existing = await TeachingAssignment.findAll({
    where: { teacherId, subjectId, classId: uniqueClassIds },
    transaction,
  });
  const alreadyHave = new Set(existing.map((a) => a.classId));
  for (const classId of uniqueClassIds) {
    if (!alreadyHave.has(classId)) {
      await TeachingAssignment.create({ teacherId, subjectId, classId }, { transaction });
    }
  }
}

export async function assignTeacher(data) {
  try {
    await sequelize.transaction((transaction) => assignInTransaction(data, transaction));
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      throw httpError("This teacher already has that subject in one of these classes.", 409);
    }
    throw error;
  }
  return listAssignments({ teacherId: data.teacherId, subjectId: data.subjectId });
}

// filters: any of { teacherId, subjectId, classId }
export async function listAssignments(filters = {}) {
  const where = {};
  for (const key of ["teacherId", "subjectId", "classId"]) {
    if (filters[key]) where[key] = filters[key];
  }
  return await TeachingAssignment.findAll({
    where,
    include: assignmentInclude,
    order: [["createdAt", "ASC"]],
  });
}

export async function removeAssignment(id) {
  const assignment = await TeachingAssignment.findByPk(id);
  if (!assignment) throw httpError("Assignment not found.", 404);
  await assignment.destroy();
}

// The logged-in teacher's own subjects and classes
export async function getAssignmentsForUser(userId) {
  const teacher = await Teacher.findOne({ where: { userId } });
  if (!teacher) return [];
  return listAssignments({ teacherId: teacher.id });
}

// Who may enter or read the marks of one subject in one class:
// an admin always, a teacher only when an assignment links them to that subject and class.
export async function assertCanHandleResults(actor, subjectId, classId) {
  if (actor.role === "admin") return;

  const teacher = await Teacher.findOne({ where: { userId: actor.id }, attributes: ["id"] });
  const allowed = teacher
    ? await TeachingAssignment.findOne({ where: { teacherId: teacher.id, subjectId, classId }, attributes: ["id"] })
    : null;

  if (!allowed) {
    throw httpError("You are not assigned to teach this subject in this class.", 403);
  }
}
