import { fn, col, where } from "sequelize";
import Student from "../models/studentModel.js";
import SchoolClass from "../models/classModel.js";
import User from "../models/userModel.js";
import sequelize from "../config/database.js";
import { hashPassword } from "../utils/hashPassword.js";
import { generatePassword } from "../utils/generatePassword.js";
import { normalizeLoginEmail } from "../utils/normalizeEmail.js";
import { runUnscoped } from "../utils/tenantContext.js";

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// The student record that belongs to a logged-in user (null if not linked)
export async function getStudentByUserId(userId) {
  return await Student.findOne({
    where: { userId },
    include: [{ model: SchoolClass, attributes: ["id", "name", "arm"] }],
  });
}

// Admin: connect a student record to an existing user account (matched by email)
export async function linkStudentAccount(studentId, email) {
  const student = await Student.findByPk(studentId);
  if (!student) throw httpError("Student not found.", 404);

  // Case-insensitive match; the validator has already normalized the email
  // the same way registration does
  const user = await User.findOne({
    where: where(fn("lower", col("email")), email.trim().toLowerCase()),
  });
  if (!user) throw httpError("No user account was found with that email.", 404);

  if (user.role !== "student") {
    throw httpError("That account does not have the student role.", 400);
  }

  const alreadyUsed = await Student.findOne({ where: { userId: user.id } });
  if (alreadyUsed && alreadyUsed.id !== student.id) {
    throw httpError("That account is already linked to another student.", 409);
  }

  if (student.userId && student.userId !== user.id) {
    throw httpError(
      "This student is already linked to a different account. Unlink it first.",
      409
    );
  }

  await student.update({ userId: user.id });
  return student;
}

// Admin: disconnect a student record from its account
export async function unlinkStudentAccount(studentId) {
  const student = await Student.findByPk(studentId);
  if (!student) throw httpError("Student not found.", 404);

  await student.update({ userId: null });
  return student;
}

// ---------------------------------------------------------------------------
// Create a student AND their login in one go (all or nothing).
// ---------------------------------------------------------------------------

// Login emails are unique across ALL schools, so this lookup must not be school-scoped
async function assertLoginEmailFree(email, message) {
  const taken = await runUnscoped(() =>
    User.findOne({ where: { email }, attributes: ["id"] })
  );
  if (taken) throw httpError(message, 409);
}

function mapUniqueError(error) {
  if (error.name === "SequelizeUniqueConstraintError") {
    return httpError("A student or login with these details already exists.", 409);
  }
  return error;
}

function accountResult(student, email, password, plain) {
  return {
    student,
    account: { email, ...(password ? {} : { temporaryPassword: plain }) },
  };
}

// data: { firstName, lastName, gender, dateOfBirth, admissionNumber, classId, email (already normalized), password? }
export async function createStudentWithAccount(data) {
  const { firstName, lastName, gender, dateOfBirth, admissionNumber, classId, email, password, repeater } = data;

  // Same checks as a plain student create (all automatically limited to the caller's school)
  if (await Student.findOne({ where: { admissionNumber } })) {
    throw httpError("Admission number already exists.", 409);
  }
  if (!(await SchoolClass.findByPk(classId))) {
    throw httpError("Class not found.", 404);
  }
  if (await Student.findOne({ where: { email } })) {
    throw httpError("A student with this email already exists.", 409);
  }
  await assertLoginEmailFree(email, "A login with this email already exists.");

  const plain = password || generatePassword();
  const hashed = await hashPassword(plain);

  try {
    const student = await sequelize.transaction(async (transaction) => {
      const user = await User.create(
        { firstName, lastName, email, password: hashed, role: "student" },
        { transaction }
      );
      return await Student.create(
        { firstName, lastName, gender, dateOfBirth, admissionNumber, classId, email, repeater: repeater === true, userId: user.id },
        { transaction }
      );
    });

    return accountResult(student, email, password, plain);
  } catch (error) {
    throw mapUniqueError(error);
  }
}

// Give an EXISTING student (one with no login yet) a login, using the student's email.
// A student without an email needs one here: `newEmail` (already normalized) is saved on the
// student and used as the login.
export async function createAccountForStudent(studentId, password, newEmail) {
  const student = await Student.findByPk(studentId);
  if (!student) throw httpError("Student not found.", 404);

  if (student.userId) {
    throw httpError("This student already has a login.", 409);
  }

  if (!student.email && !newEmail) {
    throw httpError("This student has no email address. Enter an email to create a login.", 400);
  }

  const email = await normalizeLoginEmail(student.email || newEmail);
  if (!email) {
    throw httpError("The student's email address cannot be used for a login.", 400);
  }

  if (!student.email) {
    const taken = await Student.findOne({ where: { email: newEmail } });
    if (taken) throw httpError("A student with this email already exists.", 409);
  }

  await assertLoginEmailFree(
    email,
    "A login with this email already exists. Link it with link-account instead."
  );

  const plain = password || generatePassword();
  const hashed = await hashPassword(plain);

  try {
    await sequelize.transaction(async (transaction) => {
      const user = await User.create(
        { firstName: student.firstName, lastName: student.lastName, email, password: hashed, role: "student" },
        { transaction }
      );
      await student.update({ userId: user.id, ...(student.email ? {} : { email: newEmail }) }, { transaction });
    });

    return accountResult(student, email, password, plain);
  } catch (error) {
    throw mapUniqueError(error);
  }
}
