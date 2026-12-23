import User from "../models/userModel.js";
import School from "../models/schoolModel.js";
import { runUnscoped } from "../utils/tenantContext.js";
import { hashPassword, comparePassword } from "../utils/hashPassword.js"
import { generateToken } from "../utils/generateToken.js";
import { studentAccessOpen, STUDENT_CLOSED_MESSAGE } from "../utils/studentAccess.js";

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

//*Login an existing user
// Accounts are created by the super admin (school admins) or by a school admin
// (teachers and students). There is no public registration.
export async function loginUser(loginData) {
  // Nobody is logged in yet, so there is no school to scope to: look the
  // account up across all schools (email is globally unique)
  return runUnscoped(() => loginUserUnscoped(loginData));
}

async function loginUserUnscoped(loginData) {

  const { email, password } = loginData;

  // Find user by email
  const user = await User.findOne({ where: { email }});

  // Same message for "no such user" and "wrong password"
  if (!user) {
    throw httpError("Invalid email or password.", 401);
  }

  const passwordMatch = await comparePassword(password, user.password);

  if (!passwordMatch) {
    throw httpError("Invalid email or password.", 401);
  }

  // Checked after the password, like the school checks below
  if (user.role === "student" && !studentAccessOpen()) {
    throw httpError(STUDENT_CLOSED_MESSAGE, 403);
  }

  // Everyone except the super admin must belong to an active school.
  // (Checked only after the password is correct so this cannot be used
  // to discover which emails exist.)
  let school = null;

  if (user.role !== "super_admin") {
    school = user.schoolId
      ? await School.findByPk(user.schoolId, { attributes: ["id", "name", "code", "status"] })
      : null;

    if (!school) {
      throw httpError("This account is not attached to a school.", 403);
    }

    if (school.status !== "active") {
      throw httpError("This school's account is suspended. Please contact support.", 403);
    }
  }

  // Generate JWT
  const token = generateToken(user);

  const userResponse = user.toJSON()
  delete userResponse.password

  return {
    user: userResponse,
    school: school ? { id: school.id, name: school.name, code: school.code } : null,
    token
  }
}

//*Change the logged-in user's own password
export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findByPk(userId);

  if (!user) {
    throw httpError("User not found.", 404);
  }

  const matches = await comparePassword(currentPassword, user.password);

  if (!matches) {
    throw httpError("Current password is incorrect.", 400);
  }

  await user.update({ password: await hashPassword(newPassword) });
}
