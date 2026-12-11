import { body, param } from "express-validator";

// Validate creating a teacher
export const createTeacherValidator = [
  body("userId").isUUID().withMessage("A valid user ID is required."),
  body("staffId").trim().notEmpty().withMessage("Staff ID is required."),
  body("department").optional().isString().withMessage("Department must be a string."),
  body("phone").optional().isMobilePhone("any").withMessage("Invalid phone number."),
  body("qualification").optional().isString().withMessage("Qualification must be a string.")
];

// Validate updating a teacher
export const updateTeacherValidator = [
  param("id").isUUID().withMessage("Invalid teacher ID."),
  body("staffId").optional().trim().notEmpty().withMessage("Staff ID cannot be empty."),
  body("department").optional().isString().withMessage("Department must be a string."),
  body("phone").optional().isMobilePhone("any").withMessage("Invalid phone number."),
  body("qualification").optional().isString().withMessage("Qualification must be a string.")
];

// Validate teacher ID
export const idParamValidator = [
  param("id").isUUID().withMessage("Invalid teacher ID.")
];

// Create a teacher together with their login (and optional first subjects/classes)
export const createTeacherWithAccountValidator = [
  body("firstName").trim().notEmpty().withMessage("First name is required."),
  body("lastName").trim().notEmpty().withMessage("Last name is required."),
  // The login email: normalized exactly like the login form does
  body("email").trim().isEmail().withMessage("A valid email is required.").normalizeEmail(),
  body("staffId").trim().notEmpty().withMessage("Staff ID is required."),
  body("department").optional().isString().withMessage("Department must be a string."),
  body("phone").optional().isMobilePhone("any").withMessage("Invalid phone number."),
  body("qualification").optional().isString().withMessage("Qualification must be a string."),
  body("password").optional().isLength({ min: 8 }).withMessage("Password must be at least 8 characters long."),
  body("assignments").optional().isArray().withMessage("Assignments must be a list."),
  body("assignments.*.subjectId").isUUID().withMessage("Every assignment needs a valid subject."),
  body("assignments.*.classIds").isArray({ min: 1 }).withMessage("Every assignment needs at least one class."),
  body("assignments.*.classIds.*").isUUID().withMessage("Every class must be a valid class."),
];
