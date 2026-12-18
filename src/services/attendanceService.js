import Attendance from "../models/attendanceModel.js";
import Student from "../models/studentModel.js";
import sequelize from "../config/database.js";
import {
  getAttendanceClassScope,
  assertCanUseStudentsAttendance,
} from "./teachingAssignmentService.js";

// Mark attendance
export async function createAttendance(attendanceData, actor) {
  const { studentId, date } = attendanceData;

  // 404 if the student does not exist, 403 if a teacher is not assigned to the student's class
  await assertCanUseStudentsAttendance(actor, [studentId]);

  // Prevent duplicate attendance for the same date
  const existingAttendance = await Attendance.findOne({ where: {studentId, date}});

  if (existingAttendance) {
    const error = new Error("Attendance has already been marked for this student on the selected date.");
    error.statusCode = 409;
    throw error;
  }

  return await Attendance.create(attendanceData);
}

// Get attendance records, optionally filtered by class and/or date
export async function getAllAttendance({ classId, date } = {}, actor) {
  const where = {};
  if (date) where.date = date;

  const studentInclude = {
    model: Student,
    attributes: ["id", "firstName", "lastName", "admissionNumber", "classId"],
  };

  // A teacher only ever sees the classes they are assigned to.
  const scope = await getAttendanceClassScope(actor);

  if (classId) {
    if (scope && !scope.includes(classId)) {
      const error = new Error("You are not assigned to teach in this class.");
      error.statusCode = 403;
      throw error;
    }
    // Filtering by class means joining on Student and keeping only matching rows
    studentInclude.where = { classId };
    studentInclude.required = true;
  } else if (scope) {
    if (scope.length === 0) return [];
    studentInclude.where = { classId: scope };
    studentInclude.required = true;
  }

  return await Attendance.findAll({
    where,
    include: [studentInclude],
    order: [["date", "DESC"]],
  });
}

// Mark (or correct) attendance for many students on one date, atomically.
// Existing records for that date are updated, missing ones are created.
export async function bulkMarkAttendance({ date, records }, actor) {
  // If a student appears twice, the last entry wins
  const latest = new Map(records.map((r) => [r.studentId, r.status]));
  const studentIds = [...latest.keys()];

  // 404 for unknown students, 403 if any student is outside the teacher's classes.
  // Nothing is saved unless every student passes.
  await assertCanUseStudentsAttendance(actor, studentIds);

  return await sequelize.transaction(async (transaction) => {
    const existing = await Attendance.findAll({
      where: { date, studentId: studentIds },
      transaction,
    });
    const existingByStudent = new Map(existing.map((a) => [a.studentId, a]));

    let created = 0;
    let updated = 0;

    for (const [studentId, status] of latest) {
      const current = existingByStudent.get(studentId);

      if (!current) {
        await Attendance.create({ studentId, date, status }, { transaction });
        created++;
      } else if (current.status !== status) {
        await current.update({ status }, { transaction });
        updated++;
      }
    }

    return {
      date,
      created,
      updated,
      unchanged: latest.size - created - updated,
    };
  });
}

// Get attendance by ID
export async function getAttendanceById(id, actor) {
  const record = await Attendance.findByPk(id, {
    include: [
        {
            model: Student,
            attributes: [
            "id",
            "firstName",
            "lastName",
            "admissionNumber",
            "classId",
            ]
        }
    ]
  });

  if (record) await assertCanUseStudentsAttendance(actor, [record.studentId]);
  return record;
}

// Get attendance history for one student
export async function getAttendanceByStudent(studentId, actor) {
  // Admins keep the old behaviour (an unknown id just returns an empty list).
  // A teacher must be assigned to the student's class.
  if (actor.role !== "admin") await assertCanUseStudentsAttendance(actor, [studentId]);

  return await Attendance.findAll({
    where: {
      studentId,
    },
    order: [["date", "DESC"]],
  });
}

// Update attendance
export async function updateAttendance(id, updatedData, actor) {
  const attendance = await Attendance.findByPk(id);

  if (!attendance) {
    const error = new Error("Attendance record not found.");
    error.statusCode = 404;
    throw error;
  }

  await assertCanUseStudentsAttendance(actor, [attendance.studentId]);

  // Only the status and the date may change. studentId is never accepted here:
  // moving a record to another student could point it at another school.
  const { status, date } = updatedData || {};
  const changes = {};
  if (status !== undefined) changes.status = status;
  if (date !== undefined) changes.date = date;

  await attendance.update(changes);

  return attendance;
}

// Delete attendance
export async function deleteAttendance(id) {
  const attendance = await Attendance.findByPk(id);

  if (!attendance) {
    const error = new Error("Attendance record not found.");
    error.statusCode = 404;
    throw error;
  }

  await attendance.destroy();
}

// Attendance history of the student linked to the logged-in user
export async function getAttendanceForUser(userId) {
  const student = await Student.findOne({
    where: { userId },
    attributes: ["id"],
  });

  if (!student) {
    const error = new Error(
      "No student record is linked to this account yet. Please contact the school administrator."
    );
    error.statusCode = 404;
    throw error;
  }

  return await Attendance.findAll({
    where: { studentId: student.id },
    order: [["date", "DESC"]],
  });
}
