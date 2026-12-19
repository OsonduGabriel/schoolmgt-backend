import { body, param, query } from "express-validator";

// Validate recording a result
export const createResultValidator = [
  body("studentId").isUUID().withMessage("A valid student ID is required."),
  body("subjectId").isUUID().withMessage("A valid subject ID is required."),
  body("term").isIn(["First Term", "Second Term", "Third Term"]).withMessage("Invalid term."),
  body("session").matches(/^\d{4}\/\d{4}$/).withMessage("Session must be in the format YYYY/YYYY."),
  body("caScore").isFloat({ min: 0, max: 40 }).withMessage("CA score must be between 0 and 40."),
  body("examScore").isFloat({ min: 0, max: 60 }).withMessage("Exam score must be between 0 and 60.")
];

// Validate updating a result
export const updateResultValidator = [
  param("id").isUUID().withMessage("Invalid result ID."),
  body("caScore").optional().isFloat({ min: 0, max: 40 }).withMessage("CA score must be between 0 and 40."),
  body("examScore").optional().isFloat({ min: 0, max: 60 }).withMessage("Exam score must be between 0 and 60.")
];

// Validate result ID
export const idParamValidator = [
  param("id").isUUID().withMessage("Invalid result ID.")
];

// Validate transcript request
export const transcriptParamValidator = [
  param("studentId").isUUID().withMessage("Invalid student ID.")
];

// Validate report card request
export const reportCardParamValidator = [
  param("studentId").isUUID().withMessage("Invalid student ID."),
  param("term").isIn(["First Term", "Second Term", "Third Term"]).withMessage("Invalid term."),
  param("session").matches(/^\d{4}\/\d{4}$/).withMessage("Session must be in the format YYYY/YYYY.")
];

const termRule = (location) =>
  location("term").isIn(["First Term", "Second Term", "Third Term"]).withMessage("Invalid term.");
const sessionRule = (location) =>
  location("session").matches(/^\d{4}\/\d{4}$/).withMessage("Session must be in the format YYYY/YYYY.");

// GET /results/sheet
export const sheetQueryValidator = [
  query("classId").isUUID().withMessage("A valid class is required."),
  query("subjectId").isUUID().withMessage("A valid subject is required."),
  termRule(query),
  sessionRule(query),
];

// GET /results/class-summary
export const classSummaryQueryValidator = [
  query("classId").isUUID().withMessage("A valid class is required."),
  termRule(query),
  sessionRule(query),
];

// POST /results/bulk
export const bulkResultValidator = [
  body("classId").isUUID().withMessage("A valid class is required."),
  body("subjectId").isUUID().withMessage("A valid subject is required."),
  termRule(body),
  sessionRule(body),
  body("records").isArray({ min: 1, max: 200 }).withMessage("Send between 1 and 200 marks."),
  body("records.*.studentId").isUUID().withMessage("Every mark needs a valid student."),
  body("records.*.caScore").isFloat({ min: 0, max: 40 }).withMessage("CA score must be between 0 and 40."),
  body("records.*.examScore").isFloat({ min: 0, max: 60 }).withMessage("Exam score must be between 0 and 60."),
];

// GET /results/remarks
export const remarksQueryValidator = [
  query("classId").isUUID().withMessage("A valid class is required."),
  termRule(query),
  sessionRule(query),
];

// PUT /results/remarks
const remarkText = (field) =>
  body(`records.*.${field}`)
    .optional()
    .isString().withMessage("A remark must be text.")
    .bail()
    .isLength({ max: 500 }).withMessage("A remark can have at most 500 characters.");

export const saveRemarksValidator = [
  body("classId").isUUID().withMessage("A valid class is required."),
  termRule(body),
  sessionRule(body),
  body("records").isArray({ min: 1, max: 200 }).withMessage("Send between 1 and 200 students."),
  body("records.*.studentId").isUUID().withMessage("Every remark needs a valid student."),
  remarkText("teacherRemark"),
  remarkText("principalRemark"),
];
