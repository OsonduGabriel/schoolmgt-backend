/**
 * @swagger
 * tags:
 *   - name: Assignments
 *     description: Which teacher teaches which subject in which class
 *
 * /api/v1/assignments:
 *   post:
 *     summary: Give a teacher a subject in one or more classes (admin)
 *     description: >
 *       Creates one assignment per class. A class that already has this teacher
 *       for this subject is skipped. If another teacher already teaches the subject
 *       in one of the classes, nothing is created and 409 is returned.
 *     tags:
 *       - Assignments
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateAssignment'
 *     responses:
 *       201:
 *         description: Assignments saved (returns this teacher's assignments for the subject)
 *       404:
 *         description: Teacher, subject or class not found
 *       409:
 *         description: Another teacher already teaches the subject in one of the classes
 *
 *   get:
 *     summary: List teaching assignments (admin)
 *     tags:
 *       - Assignments
 *     parameters:
 *       - in: query
 *         name: teacherId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: subjectId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: classId
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Assignments with teacher, subject and class details
 *
 * /api/v1/assignments/{id}:
 *   delete:
 *     summary: Remove one teaching assignment (admin)
 *     tags:
 *       - Assignments
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Assignment removed
 *       404:
 *         description: Assignment not found
 */

import { Router } from "express";
import { create, getAll, remove } from "../controllers/assignmentController.js";
import {
  createAssignmentValidator,
  listAssignmentsValidator,
  assignmentIdValidator,
} from "../validators/assignmentValidator.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const router = Router();

router.use(authenticateUser);

router.post("/", authorizeRoles("admin"), createAssignmentValidator, validateRequest, create);
router.get("/", authorizeRoles("admin"), listAssignmentsValidator, validateRequest, getAll);
router.delete("/:id", authorizeRoles("admin"), assignmentIdValidator, validateRequest, remove);

export default router;
