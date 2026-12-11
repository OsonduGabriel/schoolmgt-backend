import { body, param, query } from "express-validator";

// Give a teacher a subject in one or more classes
export const createAssignmentValidator = [
  body("teacherId").isUUID().withMessage("A valid teacher is required."),
  body("subjectId").isUUID().withMessage("A valid subject is required."),
  body("classIds").isArray({ min: 1 }).withMessage("Select at least one class."),
  body("classIds.*").isUUID().withMessage("Every class must be a valid class."),
];

export const listAssignmentsValidator = [
  query("teacherId").optional().isUUID().withMessage("Invalid teacher ID."),
  query("subjectId").optional().isUUID().withMessage("Invalid subject ID."),
  query("classId").optional().isUUID().withMessage("Invalid class ID."),
];

export const assignmentIdValidator = [
  param("id").isUUID().withMessage("Invalid assignment ID."),
];
