import { body, param } from "express-validator";

export const linkAccountValidator = [
  param("id").isUUID().withMessage("Invalid student ID."),

  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required.")
    .isEmail()
    .withMessage("A valid email is required.")
    .normalizeEmail(),
];

export const unlinkAccountValidator = [
  param("id").isUUID().withMessage("Invalid student ID."),
];

// Create a student together with their login
export const createStudentWithAccountValidator = [
  body("firstName").trim().notEmpty().withMessage("First name is required."),
  body("lastName").trim().notEmpty().withMessage("Last name is required."),
  body("gender").isIn(["Male", "Female"]).withMessage("Gender must be Male or Female."),
  body("dateOfBirth").isISO8601().withMessage("Date of birth must be a valid date."),
  body("admissionNumber").trim().notEmpty().withMessage("Admission number is required."),
  body("classId").isUUID().withMessage("A valid class is required."),
  body("repeater").optional().isBoolean({ strict: true }).withMessage("Repeater must be true or false."),
  // The login email: normalized exactly like the login form does
  body("email")
    .trim()
    .isEmail()
    .withMessage("A valid email is required to create a login.")
    .normalizeEmail(),
  body("password")
    .optional()
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters long."),
];

// Give an existing student a login
export const createAccountValidator = [
  param("id").isUUID().withMessage("Invalid student ID."),
  // Only needed when the student has no email yet: it becomes the student's email and login
  body("email")
    .optional({ values: "falsy" })
    .trim()
    .isEmail()
    .withMessage("A valid email is required to create a login.")
    .normalizeEmail(),
  body("password")
    .optional()
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters long."),
];
