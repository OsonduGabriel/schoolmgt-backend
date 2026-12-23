import { body, param, validationResult } from "express-validator";

// Validation rules for creating a student
export const createStudentValidator = [
  body("firstName")
    .trim()
    .notEmpty()
    .withMessage("First name is required."),

  body("lastName")
    .trim()
    .notEmpty()
    .withMessage("Last name is required."),

  body("gender")
    .isIn(["Male", "Female"])
    .withMessage("Gender must be Male or Female."),

  body("dateOfBirth")
    .isISO8601()
    .withMessage("Date of birth must be a valid date."),

  body("admissionNumber")
    .trim()
    .notEmpty()
    .withMessage("Admission number is required."),

  body("classId")
    .isUUID()
    .withMessage("A valid class is required."),

  body("repeater").optional().isBoolean({ strict: true }).withMessage("Repeater must be true or false."),

  // Optional: leave it out (or blank) for a student without an email
  body("email")
    .optional({ values: "falsy" })
    .trim()
    .isEmail()
    .withMessage("Enter a valid email address or leave it empty.")
];

// Validation rules for updating a student - use optional since its not a must to update every field of a student
export const updateStudentValidator = [
  param("id")
  .isUUID()
  .withMessage("Invalid student ID."),

  body("firstName").optional().trim().notEmpty(),

  body("lastName").optional().trim().notEmpty(),

  body("gender")
    .optional()
    .isIn(["Male", "Female"]),

  body("dateOfBirth")
    .optional()
    .isISO8601(),

  body("classId")
  .optional()
  .isUUID()
  .withMessage("Invalid class ID."),

  body("repeater").optional().isBoolean({ strict: true }).withMessage("Repeater must be true or false."),

  // A blank email leaves the current one unchanged
  body("email")
    .optional({ values: "falsy" })
    .trim()
    .isEmail()
    .withMessage("Enter a valid email address or leave it empty.")
];

