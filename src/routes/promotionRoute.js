/**
 * @swagger
 * /api/v1/promotions:
 *   get:
 *     summary: Students of a class still to be promoted for a session (admin)
 *     tags: [Promotion]
 *     parameters:
 *       - { in: query, name: classId, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: session, required: true, schema: { type: string, example: 2026/2027 } }
 *     responses:
 *       200: { description: "{ students, recorded }" }
 *   post:
 *     summary: Move students up or keep them as repeaters (admin)
 *     tags: [Promotion]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [classId, session, students]
 *             properties:
 *               classId: { type: string, format: uuid }
 *               toClassId: { type: string, format: uuid }
 *               session: { type: string, description: "The school year that ended" }
 *               students:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     studentId: { type: string, format: uuid }
 *                     action: { type: string, enum: [move, repeat] }
 *     responses:
 *       200: { description: "{ moved, repeating }" }
 *   delete:
 *     summary: Undo the promotion of a class (admin)
 *     tags: [Promotion]
 *     parameters:
 *       - { in: query, name: classId, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: session, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "{ restored, leftAlone }" }
 */

import { Router } from "express";
import { body, query } from "express-validator";
import { previewPromotion, promote, undoPromotion } from "../services/promotionService.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const SESSION = /^\d{4}\/\d{4}$/;
const inQuery = [
  query("classId").isUUID().withMessage("A valid class is required."),
  query("session").matches(SESSION).withMessage("Session must be in the format YYYY/YYYY."),
];
const inBody = [
  body("classId").isUUID().withMessage("A valid class is required."),
  body("toClassId").optional({ values: "falsy" }).isUUID().withMessage("Invalid class to move to."),
  body("session").matches(SESSION).withMessage("Session must be in the format YYYY/YYYY."),
  body("students").isArray({ min: 1, max: 500 }).withMessage("Choose at least one student."),
  body("students.*.studentId").isUUID().withMessage("Invalid student ID."),
  body("students.*.action").isIn(["move", "repeat"]).withMessage("Action must be move or repeat."),
];

const answer = (work, input) => async (req, res, next) => {
  try {
    res.status(200).json({ success: true, data: await work(input(req)) });
  } catch (error) {
    next(error);
  }
};

const router = Router();
router.use(authenticateUser, authorizeRoles("admin"));
router.get("/", inQuery, validateRequest, answer(previewPromotion, (req) => req.query));
router.post("/", inBody, validateRequest, answer(promote, (req) => req.body));
router.delete("/", inQuery, validateRequest, answer(undoPromotion, (req) => req.query));

export default router;
