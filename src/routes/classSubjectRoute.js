/**
 * @swagger
 * /api/v1/classes/{id}/subjects:
 *   get:
 *     summary: Every subject of the school with this class's coefficient, group and order (admin, teacher)
 *     tags: [Grading]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Subjects with included, coefficient, groupName, order }
 *   put:
 *     summary: Replace the subject list of a class (admin)
 *     description: 'Body { subjects: [{ subjectId, coefficient, groupName?, order? }] }. Subjects not listed are no longer part of the class report card.'
 *     tags: [Grading]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Saved list }
 *       404: { description: Class or subject not found }
 *
 * /api/v1/classes/{id}/subjects/copy:
 *   post:
 *     summary: Copy the subject list of another class (admin)
 *     description: 'Body { fromClassId }.'
 *     tags: [Grading]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Saved list }
 */

import { Router } from "express";
import {
  listClassSubjectsHandler, saveClassSubjectsHandler, copyClassSubjectsHandler,
} from "../controllers/gradingController.js";
import { classIdValidator, saveClassSubjectsValidator, copyClassSubjectsValidator } from "../validators/gradingValidator.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const router = Router();
router.use(authenticateUser);

router.get("/:id/subjects", authorizeRoles("admin", "teacher"), classIdValidator, validateRequest, listClassSubjectsHandler);
router.put("/:id/subjects", authorizeRoles("admin"), saveClassSubjectsValidator, validateRequest, saveClassSubjectsHandler);
router.post("/:id/subjects/copy", authorizeRoles("admin"), copyClassSubjectsValidator, validateRequest, copyClassSubjectsHandler);

export default router;
