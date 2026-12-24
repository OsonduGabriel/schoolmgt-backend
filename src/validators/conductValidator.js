import { body, query } from "express-validator";

const TERMS = ["First Term", "Second Term", "Third Term"];
const SESSION = /^\d{4}\/\d{4}$/;

export const conductQueryValidator = [
  query("classId").isUUID().withMessage("A valid class is required."),
  query("term").isIn(TERMS).withMessage("Invalid term."),
  query("session").matches(SESSION).withMessage("Session must be in the format YYYY/YYYY."),
];

const shortText = (v) => v === null || (typeof v === "string" && v.trim().length <= 100);

// 0 or more, or null / "" to leave it blank on the card
const amount = (v) => {
  if (v === null || v === "") return true;
  if (typeof v !== "number" && typeof v !== "string") return false;
  const n = Number(v);
  return String(v).trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 10000;
};

const optional = (field) => body(`records.*.${field}`).optional({ values: "undefined" });

export const conductBodyValidator = [
  body("classId").isUUID().withMessage("A valid class is required."),
  body("term").isIn(TERMS).withMessage("Invalid term."),
  body("session").matches(SESSION).withMessage("Session must be in the format YYYY/YYYY."),
  body("records").isArray({ min: 1, max: 200 }).withMessage("Send between 1 and 200 records."),
  body("records.*.studentId").isUUID().withMessage("Invalid student ID."),
  optional("promotionGranted").isBoolean({ strict: true }).withMessage("Promote anyway must be true or false."),
  optional("punishment").custom(shortText).withMessage("Punishment must be at most 100 characters."),
  optional("dismissal").custom(shortText).withMessage("Dismissal must be at most 100 characters."),
  optional("absences").custom(amount).withMessage("Total absences must be 0 or more."),
  optional("lateness").custom(amount).withMessage("Lateness must be 0 or more."),
  optional("suspension").custom(amount).withMessage("Suspension must be 0 or more."),
];
