import { Mark } from "../models/index.js";
import { Op } from "sequelize"; //for searching
import Student from "../models/studentModel.js";
import SchoolClass from "../models/classModel.js";

// NOTE on schools: every query below is automatically limited to the caller's
// school by the tenant guard (models/tenantGuard.js), and new students get the
// caller's school. What the guard cannot know is that a classId sent by the
// client must be one of THIS school's classes, so that is checked here.

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function assertClassExists(classId) {
  const schoolClass = await SchoolClass.findByPk(classId);
  if (!schoolClass) {
    throw httpError("Class not found.", 404);
  }
}

// Fields a client may never set directly. A blank email means "no email".
function clean(data) {
  const { userId, schoolId, id, ...rest } = data || {};
  if (typeof rest.email === "string") {
    rest.email = rest.email.trim() || undefined;
  }
  return rest;
}

async function assertEmailFree(email, exceptId) {
  if (!email) return;
  const taken = await Student.findOne({ where: { email } });
  if (taken && taken.id !== exceptId) {
    throw httpError("A student with this email already exists.", 409);
  }
}

// Create a student
export async function createStudent(studentData) {
  const data = clean(studentData);

  const existingStudent = await Student.findOne({ where: { admissionNumber: data.admissionNumber } });

  if (existingStudent) {
    throw httpError("Admission number already exists.", 409);
  }

  await assertClassExists(data.classId);
  await assertEmailFree(data.email);

  return await Student.create(data);
}

// Get all students
export async function getAllStudents() {
  return await Student.findAll({
    order: [["createdAt", "DESC"]],
  });
}

// Get a student by ID (null when not found; the controller turns that into 404)
export async function getStudentById(id) {
  return await Student.findByPk(id);
}

// Update a student
export async function updateStudent(id, updatedData) {
  const student = await Student.findByPk(id);

  if (!student) {
    throw httpError("Student not found.", 404);
  }

  const data = clean(updatedData);

  if (data.classId && data.classId !== student.classId) {
    await assertClassExists(data.classId);
  }

  await assertEmailFree(data.email, student.id);

  // Marks entered before marks recorded their class belong to the class being left
  if (data.classId && data.classId !== student.classId) {
    await Mark.update({ classId: student.classId }, { where: { studentId: student.id, classId: null } });
  }

  await student.update(data);

  return student;
}

// Delete a student
export async function deleteStudent(id) {
  const student = await Student.findByPk(id);

  if (!student) {
    throw httpError("Student not found.", 404);
  }

  await student.destroy();

  return;
}

// Search students by first name or last name
export async function searchStudents(keyword) {
  return await Student.findAll({
    where: {
      [Op.or]: [
        {
          firstName: {
            [Op.iLike]: `%${keyword}%`,
          },
        },
        {
          lastName: {
            [Op.iLike]: `%${keyword}%`,
          },
        }
      ],
    },
    order: [["firstName", "ASC"]],
  });
}

// Get students by class
export async function getStudentsByClass(classId) {
  return await Student.findAll({
    where: {
      classId,
    },
    order: [["lastName", "ASC"]],
  });
}
