/**
 * @swagger
 * /api/v1/conduct/classes:
 *   get:
 *     summary: Classes whose discipline and attendance the caller may enter (admin all, teacher where class master)
 *     tags: [Conduct]
 *     responses:
 *       200: { description: "[{ id, name, arm }]" }
 * /api/v1/conduct:
 *   get:
 *     summary: Discipline and attendance of a class for one term (admin, class master)
 *     tags: [Conduct]
 *     parameters:
 *       - { in: query, name: classId, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: term, required: true, schema: { type: string, enum: [First Term, Second Term, Third Term] } }
 *       - { in: query, name: session, required: true, schema: { type: string, example: 2026/2027 } }
 *     responses:
 *       200: { description: "One row per student; null means blank on the card" }
 *       403: { description: Not the class master }
 *   put:
 *     summary: Save discipline and attendance (admin, class master)
 *     description: A field that is left out is unchanged; null or an empty text clears it.
 *     tags: [Conduct]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [classId, term, session, records]
 *             properties:
 *               classId: { type: string, format: uuid }
 *               term: { type: string }
 *               session: { type: string, example: 2026/2027 }
 *               records:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     studentId: { type: string, format: uuid }
 *                     punishment: { type: string, nullable: true }
 *                     absences: { type: number, nullable: true }
 *                     lateness: { type: number, nullable: true, description: "hours" }
 *                     suspension: { type: number, nullable: true, description: days }
 *                     dismissal: { type: string, nullable: true }
 *     responses:
 *       200: { description: Saved }
 *       400: { description: Validation error or student not in the class }
 *       403: { description: Not the class master }
 */

import { Router } from "express";
import { listClasses, getSheet, save } from "../controllers/conductController.js";
import { conductQueryValidator, conductBodyValidator } from "../validators/conductValidator.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const router = Router();
router.use(authenticateUser, authorizeRoles("admin", "teacher"));

router.get("/classes", listClasses);
router.get("/", conductQueryValidator, validateRequest, getSheet);
router.put("/", conductBodyValidator, validateRequest, save);

export default router;
