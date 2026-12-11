import { Teacher, User } from "../models/index.js";
import sequelize from "../config/database.js";
import { hashPassword } from "../utils/hashPassword.js";
import { generatePassword } from "../utils/generatePassword.js";
import { runUnscoped } from "../utils/tenantContext.js";
import { assignInTransaction } from "./teachingAssignmentService.js";

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// Login emails are unique across ALL schools, so this lookup must not be school-scoped
async function assertLoginEmailFree(email) {
  const taken = await runUnscoped(() => User.findOne({ where: { email }, attributes: ["id"] }));
  if (taken) throw httpError("A login with this email already exists.", 409);
}

// Create a teacher AND their login in one go (all or nothing), optionally with
// their first subjects and classes.
// data: { firstName, lastName, email (already normalized), staffId, department?, phone?,
//         qualification?, password?, assignments?: [{ subjectId, classIds }] }
export async function createTeacherWithAccount(data) {
  const { firstName, lastName, email, staffId, department, phone, qualification, password, assignments } = data;

  // Same duplicate checks as the rest of the system (limited to the caller's school)
  if (await Teacher.findOne({ where: { staffId } })) {
    throw httpError("A teacher with this staff ID already exists.", 409);
  }
  if (phone && (await Teacher.findOne({ where: { phone } }))) {
    throw httpError("A teacher with this phone number already exists.", 409);
  }
  await assertLoginEmailFree(email);

  const plain = password || generatePassword();
  const hashed = await hashPassword(plain);

  let teacherId;
  try {
    await sequelize.transaction(async (transaction) => {
      const user = await User.create(
        { firstName, lastName, email, password: hashed, role: "teacher" },
        { transaction }
      );
      const teacher = await Teacher.create(
        { userId: user.id, staffId, department, phone, qualification },
        { transaction }
      );
      teacherId = teacher.id;

      for (const row of assignments || []) {
        await assignInTransaction({ teacherId: teacher.id, subjectId: row.subjectId, classIds: row.classIds }, transaction);
      }
    });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      throw httpError("A teacher or login with these details already exists.", 409);
    }
    throw error;
  }

  const teacher = await Teacher.findByPk(teacherId, {
    include: [{ model: User, attributes: ["id", "firstName", "lastName", "email", "role"] }],
  });

  return {
    teacher,
    account: { email, ...(password ? {} : { temporaryPassword: plain }) },
  };
}
