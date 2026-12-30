import { body, query } from "express-validator";

const TERMS = ["First Term", "Second Term", "Third Term"];
const SESSION = /^\d{4}\/\d{4}$/;

export const sheetValidator = [
  query("classId").isUUID().withMessage("A valid class is required."),
  query("subjectId").isUUID().withMessage("A valid subject is required."),
  query("term").isIn(TERMS).withMessage("Invalid term."),
  query("session").matches(SESSION).withMessage("Session must be in the format YYYY/YYYY."),
];

export const summaryValidator = [
  query("classId").isUUID().withMessage("A valid class is required."),
  query("term").isIn(TERMS).withMessage("Invalid term."),
  query("session").matches(SESSION).withMessage("Session must be in the format YYYY/YYYY."),
];

// the same term and session rules, without a class
export const overviewValidator = summaryValidator.slice(1);

export const bulkValidator = [
  body("classId").isUUID().withMessage("A valid class is required."),
  body("subjectId").isUUID().withMessage("A valid subject is required."),
  body("term").isIn(TERMS).withMessage("Invalid term."),
  body("session").matches(SESSION).withMessage("Session must be in the format YYYY/YYYY."),
  body("records").isArray({ min: 1, max: 200 }).withMessage("Send between 1 and 200 records."),
  body("records.*.studentId").isUUID().withMessage("Every record needs a valid student."),
  body("records.*.scores")
    .custom((scores) => {
      if (!scores || typeof scores !== "object" || Array.isArray(scores)) return false;
      return Object.values(scores).every(
        (v) => v === null || v === "" || (typeof v === "number" && Number.isFinite(v))
      );
    })
    .withMessage("scores must be an object of KEY: number (or null to clear)."),
];
