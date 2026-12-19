import { body, query } from "express-validator";

const TERMS = ["First Term", "Second Term", "Third Term"];
const SESSION = /^\d{4}\/\d{4}$/;

// a real calendar date as YYYY-MM-DD, or null / "" to clear it
const dateOrEmpty = (v) => {
  if (v === null || v === "") return true;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

export const termDetailQueryValidator = [
  query("term").isIn(TERMS).withMessage("Invalid term."),
  query("session").matches(SESSION).withMessage("Session must be in the format YYYY/YYYY."),
];

export const termDetailBodyValidator = [
  body("term").isIn(TERMS).withMessage("Invalid term."),
  body("session").matches(SESSION).withMessage("Session must be in the format YYYY/YYYY."),
  body("issuedAt").optional({ values: "undefined" }).custom((v) => v === null || (typeof v === "string" && v.trim().length <= 100)).withMessage("Place must be at most 100 characters."),
  body("issuedOn").optional({ values: "undefined" }).custom(dateOrEmpty).withMessage("Date issued must be a date (YYYY-MM-DD)."),
  body("resumesOn").optional({ values: "undefined" }).custom(dateOrEmpty).withMessage("Resumption date must be a date (YYYY-MM-DD)."),
];
