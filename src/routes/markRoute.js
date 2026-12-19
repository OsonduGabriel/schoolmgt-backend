/**
 * @swagger
 * /api/v1/marks/sheet:
 *   get:
 *     summary: Marks-entry sheet for one subject of one class (admin, assigned teacher)
 *     description: Every student with their score per assessment of the term and the calculated average, total, remark and subject rank.
 *     tags: [Grading]
 *     parameters:
 *       - { in: query, name: classId, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: subjectId, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: term, required: true, schema: { type: string, enum: [First Term, Second Term, Third Term] } }
 *       - { in: query, name: session, required: true, schema: { type: string, example: 2026/2027 } }
 *     responses:
 *       200: { description: Sheet }
 *       403: { description: Teacher not assigned to this subject and class }
 *       409: { description: Grading scheme not set up }
 *
 * /api/v1/marks/bulk:
 *   post:
 *     summary: Save scores for one subject of one class (admin, assigned teacher)
 *     description: >
 *       Body { classId, subjectId, term, session, records: [{ studentId, scores: { SEQ1: 14, SEQ2: null } }] }.
 *       A number saves the score, null (or "") removes it. All or nothing. Returns { created, updated, unchanged, cleared }.
 *     tags: [Grading]
 *     responses:
 *       200: { description: Counts }
 *       400: { description: Invalid score or student outside the class, nothing saved }
 *
 * /api/v1/marks/class-summary:
 *   get:
 *     summary: Full term calculation for a class (admin)
 *     description: Per student and subject the scores, average, total, remark and rank; group totals, grand total, average, position, passed subjects, appreciation, honour roll; and the class profile.
 *     tags: [Grading]
 *     parameters:
 *       - { in: query, name: classId, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: term, required: true, schema: { type: string } }
 *       - { in: query, name: session, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Summary }
 */

import { Router } from "express";
import { sheet, bulk, summary } from "../controllers/markController.js";
import { sheetValidator, bulkValidator, summaryValidator } from "../validators/markValidator.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const router = Router();
router.use(authenticateUser);

router.get("/sheet", authorizeRoles("admin", "teacher"), sheetValidator, validateRequest, sheet);
router.post("/bulk", authorizeRoles("admin", "teacher"), bulkValidator, validateRequest, bulk);
router.get("/class-summary", authorizeRoles("admin"), summaryValidator, validateRequest, summary);

export default router;
