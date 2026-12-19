/**
 * @swagger
 * /api/v1/report-data/class:
 *   get:
 *     summary: Report-card data for every student of a class (admin)
 *     description: One object per student, ordered by position (students without marks last), for a batch print. Needs the school's grading scheme.
 *     tags: [Grading]
 *     parameters:
 *       - { in: query, name: classId, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: term, required: true, schema: { type: string, enum: [First Term, Second Term, Third Term] } }
 *       - { in: query, name: session, required: true, schema: { type: string, example: 2026/2027 } }
 *     responses:
 *       200: { description: "{ class, term, session, configured, classSize, cards: [reportData] }" }
 *       404: { description: Class not found }
 *       409: { description: Grading scheme not set up }
 *
 * /api/v1/report-data/{studentId}/{term}/{session}:
 *   get:
 *     summary: Report-card data for one student (admin, teacher, the student themself)
 *     description: >
 *       Everything a report card shows, calculated on the server from the grading scheme: school, term, student,
 *       subjects (scores per assessment, average, coefficient, total, rank, remark, teachers) grouped by subject group
 *       with group totals, summary (grand total, average, position, passed subjects, appreciation, honour roll,
 *       work-hard-in list), class profile, remarks and the scheme's bands for the legend. A student without marks
 *       gets summary.hasResults = false. Discipline fields are null (no data yet).
 *     tags: [Grading]
 *     parameters:
 *       - { in: path, name: studentId, required: true, schema: { type: string, format: uuid } }
 *       - { in: path, name: term, required: true, schema: { type: string } }
 *       - { in: path, name: session, required: true, schema: { type: string, example: 2026/2027 } }
 *     responses:
 *       200: { description: Report data }
 *       403: { description: A student asked for another student }
 *       404: { description: Student not found }
 *       409: { description: Grading scheme not set up, or the student has no class }
 */

import { Router } from "express";
import { studentData, classData } from "../controllers/reportDataController.js";
import { reportCardParamValidator } from "../validators/resultValidator.js";
import { summaryValidator } from "../validators/markValidator.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";
import { restrictStudentToOwnRecord } from "../middleware/studentOwnership.js";

const router = Router();
router.use(authenticateUser);

router.get("/class", authorizeRoles("admin"), summaryValidator, validateRequest, classData);
router.get(
  "/:studentId/:term/:session",
  authorizeRoles("admin", "teacher", "student"),
  reportCardParamValidator,
  validateRequest,
  restrictStudentToOwnRecord,
  studentData
);

export default router;
