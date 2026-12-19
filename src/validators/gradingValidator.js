import { body, param } from "express-validator";
import { PRESETS } from "../utils/gradingPresets.js";

const TERMS = ["First Term", "Second Term", "Third Term"];

const bandRules = (field) => [
  body(field).isArray({ min: 1, max: 20 }).withMessage(`${field}: add at least one band.`),
  body(`${field}.*.minPercent`).isFloat({ min: 0, max: 100 }).withMessage("A band's minimum must be from 0 to 100."),
  body(`${field}.*.label`).isString().trim().isLength({ min: 1, max: 30 }).withMessage("Every band needs a label of up to 30 characters."),
];

export const saveSchemeValidator = [
  body("name").isString().trim().isLength({ min: 1, max: 100 }).withMessage("A name is required."),
  body("combineMethod").isIn(["average", "sum"]).withMessage("combineMethod must be average or sum."),
  body("overallMax").isFloat({ gt: 0, max: 1000 }).withMessage("overallMax must be a positive number."),
  body("passMark").isFloat({ min: 0 }).withMessage("passMark must be a number."),
  body("subjectPassMark").isFloat({ min: 0 }).withMessage("subjectPassMark must be a number."),
  body("honourRollMin").optional({ nullable: true }).isFloat({ min: 0 }).withMessage("honourRollMin must be a number."),
  ...bandRules("subjectBands"),
  body("subjectBandRules").optional().isArray({ max: 10 }).withMessage("subjectBandRules must be a list of up to 10 rules."),
  body("subjectBandRules.*.minCoefficient").optional({ nullable: true }).isFloat({ gt: 0, max: 100 }).withMessage("A rule's minimum coefficient must be greater than 0."),
  body("subjectBandRules.*.maxCoefficient").optional({ nullable: true }).isFloat({ gt: 0, max: 100 }).withMessage("A rule's maximum coefficient must be greater than 0."),
  body("subjectBandRules.*.bands").isArray({ min: 1, max: 20 }).withMessage("Every coefficient rule needs at least one band."),
  body("subjectBandRules.*.bands.*.minPercent").isFloat({ min: 0, max: 100 }).withMessage("A band's minimum must be from 0 to 100."),
  body("subjectBandRules.*.bands.*.label").isString().trim().isLength({ min: 1, max: 30 }).withMessage("Every band needs a label of up to 30 characters."),
  ...bandRules("overallBands"),
  body("assessments").isArray({ min: 1, max: 20 }).withMessage("Add at least one assessment."),
  body("assessments.*.key").matches(/^[A-Za-z0-9_]{1,20}$/).withMessage("An assessment key uses letters, digits or _ (up to 20)."),
  body("assessments.*.label").isString().trim().isLength({ min: 1, max: 60 }).withMessage("Every assessment needs a label."),
  body("assessments.*.maxScore").isFloat({ gt: 0, max: 1000 }).withMessage("An assessment maximum must be a positive number."),
  body("assessments.*.term").optional({ nullable: true }).isIn(TERMS).withMessage("Invalid term on an assessment."),
  body("assessments.*.order").optional().isInt({ min: 0, max: 1000 }).withMessage("Invalid assessment order."),
];

export const presetValidator = [
  body("preset").isIn(Object.keys(PRESETS)).withMessage(`preset must be one of: ${Object.keys(PRESETS).join(", ")}.`),
];

export const classIdValidator = [param("id").isUUID().withMessage("Invalid class ID.")];

export const saveClassSubjectsValidator = [
  param("id").isUUID().withMessage("Invalid class ID."),
  body("subjects").isArray({ max: 60 }).withMessage("subjects must be a list."),
  body("subjects.*.subjectId").isUUID().withMessage("Every subject must be a valid subject."),
  body("subjects.*.coefficient").optional().isFloat({ gt: 0, max: 100 }).withMessage("A coefficient must be greater than 0."),
  body("subjects.*.groupName").optional({ nullable: true }).isString().trim().isLength({ max: 60 }).withMessage("A group name is at most 60 characters."),
  body("subjects.*.order").optional().isInt({ min: 0, max: 1000 }).withMessage("Invalid subject order."),
];

export const copyClassSubjectsValidator = [
  param("id").isUUID().withMessage("Invalid class ID."),
  body("fromClassId").isUUID().withMessage("A valid class to copy from is required."),
];
