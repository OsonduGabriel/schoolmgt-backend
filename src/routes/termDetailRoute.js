/**
 * @swagger
 * /api/v1/term-details:
 *   get:
 *     summary: Details printed on every report card of a term (admin, teacher)
 *     description: The place the cards are issued in ("Done in ..."), the date issued and the date the school resumes, for one term and session. Nulls when nothing is saved yet.
 *     tags: [Grading]
 *     parameters:
 *       - { in: query, name: term, required: true, schema: { type: string, enum: [First Term, Second Term, Third Term] } }
 *       - { in: query, name: session, required: true, schema: { type: string, example: 2026/2027 } }
 *     responses:
 *       200: { description: "{ term, session, issuedAt, issuedOn, resumesOn }" }
 *   put:
 *     summary: Save the details printed on every report card of a term (admin)
 *     description: A field that is left out is unchanged; null or an empty text clears it. Dates are YYYY-MM-DD. Without a saved issue date the cards show the date they are opened.
 *     tags: [Grading]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [term, session]
 *             properties:
 *               term: { type: string, enum: [First Term, Second Term, Third Term] }
 *               session: { type: string, example: 2026/2027 }
 *               issuedAt: { type: string, nullable: true, example: Mutengene }
 *               issuedOn: { type: string, format: date, nullable: true }
 *               resumesOn: { type: string, format: date, nullable: true }
 *     responses:
 *       200: { description: Saved }
 *       400: { description: Validation error }
 *       403: { description: Not an admin }
 */

import { Router } from "express";
import { getDetail, saveDetail } from "../controllers/termDetailController.js";
import { termDetailQueryValidator, termDetailBodyValidator } from "../validators/termDetailValidator.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const router = Router();
router.use(authenticateUser);

router.get("/", authorizeRoles("admin", "teacher"), termDetailQueryValidator, validateRequest, getDetail);
router.put("/", authorizeRoles("admin"), termDetailBodyValidator, validateRequest, saveDetail);

export default router;
