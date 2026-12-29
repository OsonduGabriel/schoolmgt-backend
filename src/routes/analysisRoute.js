import { Router } from "express";
import { subjects } from "../controllers/analysisController.js";
import { summaryValidator } from "../validators/markValidator.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const router = Router();
router.use(authenticateUser, authorizeRoles("admin", "teacher"));

/**
 * @swagger
 * /analysis/subjects:
 *   get:
 *     summary: "Performance of each subject in a class (admin, or the class master)"
 *     tags: [Grading]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: query, name: classId, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: term, required: true, schema: { type: string, enum: [First Term, Second Term, Third Term] } }
 *       - { in: query, name: session, required: true, schema: { type: string, example: 2026/2027 } }
 *     responses:
 *       200: { description: "Figures per subject, with the three-term trend" }
 *       403: { description: "Not the class master of this class" }
 *       409: { description: "No grading scheme" }
 */
router.get("/subjects", summaryValidator, validateRequest, subjects);

export default router;
