import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import User from "../models/userModel.js";
import School from "../models/schoolModel.js";
import { runWithTenant, runUnscoped } from "../utils/tenantContext.js";
import { studentAccessOpen, STUDENT_CLOSED_MESSAGE } from "../utils/studentAccess.js";

dotenv.config();

const deny = (res, status, message) =>
  res.status(status).json({ success: false, message });

// Verify the JWT and establish WHO is calling and for WHICH school.
//
// The token only proves identity. Role and school are re-read from the database
// on every request, so a deleted user, a changed role or a suspended school
// takes effect immediately instead of when the token expires.
//
// After this runs, req.user = { id, role, schoolId } (schoolId is null only for
// the super admin). Controllers and services must use req.user.schoolId for
// scoping and never a schoolId sent by the client.
export const authenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return deny(res, 401, "Access denied. No token provided.");
    }

    // Expected format: Bearer <token>
    const [bearer, token] = authHeader.split(" ");

    if (bearer !== "Bearer" || !token) {
      return deny(res, 401, "Invalid authorization format.");
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return deny(res, 401, "Invalid or expired token.");
    }

    // Identity lookup happens before we know the school, so it is deliberately unscoped
    const user = await runUnscoped(() =>
      User.findByPk(decoded.id, { attributes: ["id", "role", "schoolId"] })
    );

    if (!user) {
      return deny(res, 401, "This account no longer exists.");
    }

    // 401 so that a student who is still signed in is signed out
    if (user.role === "student" && !studentAccessOpen()) {
      return deny(res, 401, STUDENT_CLOSED_MESSAGE);
    }

    if (user.role !== "super_admin") {
      if (!user.schoolId) {
        return deny(res, 403, "This account is not attached to a school.");
      }

      const school = await School.findByPk(user.schoolId, {
        attributes: ["id", "status"],
      });

      if (!school) {
        return deny(res, 403, "This account is not attached to a school.");
      }

      if (school.status !== "active") {
        return deny(
          res,
          403,
          "This school's account is suspended. Please contact support."
        );
      }
    }

    req.user = { id: user.id, role: user.role, schoolId: user.schoolId };

    // Everything that runs after this (validators, controllers, services and
    // every database call they make) runs inside the caller's school. The
    // tenant guard (models/tenantGuard.js) filters all school-owned tables by it.
    // The super admin is explicitly unscoped; school endpoints are closed to
    // that role by authorizeRoles, and the super admin API (stage C) will use
    // this context on purpose.
    if (user.role === "super_admin") {
      return runUnscoped(() => next());
    }
    return runWithTenant(user.schoolId, () => next());
  } catch (error) {
    next(error);
  }
};

//*Note:Authentication tells us who the user is
