import { Teacher, User } from "../models/index.js";
import sequelize from "../config/database.js";
import { sendWelcomeEmail } from "./emailService.js";

// Create a teacher profile
export async function createTeacher(teacherData) {
  const { userId, staffId, department, phone, qualification } = teacherData;

  // Ensure the linked user exists
  const user = await User.findByPk(userId);

  if (!user) {
    const error = new Error("Linked user account not found.");
    error.statusCode = 404;
    throw error;
  }

  // Ensure the linked user has the Teacher role
  if (user.role !== "teacher") {
    const error = new Error("The selected user is not assigned the Teacher role.");
    error.statusCode = 400;
    throw error;
  }

  // Prevent duplicate teacher profiles
  const existingTeacher = await Teacher.findOne({ where: { userId } });

  if (existingTeacher) {
    const error = new Error("This user already has a teacher profile.");
    error.statusCode = 409;
    throw error;
  }

  const teacher = await Teacher.create({
    userId,
    staffId,
    department,
    phone,
    qualification
  });

  // Send the welcome email in the background: a slow or blocked mail server
  // must never hold up (or fail) the request.
  sendWelcomeEmail({
    to: user.email,
    name: `${user.firstName} ${user.lastName}`,
    role: "Teacher"
  }).catch((emailError) => {
    console.error("[Teacher Service] Welcome email failed:", emailError.message);
  });

  return teacher;
}

// Get all teachers
export async function getAllTeachers({ page = 1, limit = 20 } = {}) {
  const offset = (page - 1) * limit;

  const { rows, count } = await Teacher.findAndCountAll({
    include: [
      {
        model: User,
        attributes: ["id", "firstName", "lastName", "email", "role"]
      }
    ],
    limit,
    offset,
    order: [["createdAt", "DESC"]]
  });

  return {
    data: rows,
    pagination: {
      total: count,
      page: Number(page),
      pages: Math.ceil(count / limit)
    }
  };
}

// Get teacher by ID - use id of profile created
export async function getTeacherById(id) {
  const teacher = await Teacher.findByPk(id, {
    include: [
      {
        model: User,
        attributes: ["id", "firstName", "lastName", "email", "role"]
      }
    ]
  });

  if (!teacher) {
    const error = new Error("Teacher not found.");
    error.statusCode = 404;
    throw error;
  }

  return teacher;
}

// Update teacher
export async function updateTeacher(id, updatedData) {
  const teacher = await getTeacherById(id);

  // The login account (userId) and the school can never be changed through this call
  const { userId, schoolId, id: _id, ...data } = updatedData || {};

  await teacher.update(data);

  return teacher;
}

// Delete teacher: removes the profile, its subject/class assignments (database
// cascade) AND the teacher's login, so a deleted teacher can no longer sign in.
export async function deleteTeacher(id) {
  const teacher = await getTeacherById(id);
  const userId = teacher.userId;

  await sequelize.transaction(async (transaction) => {
    await teacher.destroy({ transaction });

    const user = await User.findByPk(userId, { transaction });
    if (user && user.role === "teacher") {
      await user.destroy({ transaction });
    }
  });
}
