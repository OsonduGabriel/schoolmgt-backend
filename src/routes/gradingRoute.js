/**
 * @swagger
 * tags:
 *   - name: Grading
 *     description: Each school's own grading scheme (assessments, maxima, pass marks, bands), class subject coefficients and marks
 *
 * /api/v1/grading/scheme:
 *   get:
 *     summary: The school's grading scheme with its assessments (admin, teacher). data is null until one is set up.
 *     tags: [Grading]
 *     responses:
 *       200: { description: The scheme or null }
 *   put:
 *     summary: Create or replace the grading scheme (admin)
 *     description: >
 *       combineMethod "average" averages the assessments, each scaled to overallMax, then the subject
 *       coefficient is applied (Frankvic: SEQ1 and SEQ2 each /20). "sum" adds them up (CA /40 + Exam /60).
 *       Assessments are matched by key; one that already has marks cannot be removed (409).
 *     tags: [Grading]
 *     responses:
 *       200: { description: Saved scheme }
 *       400: { description: Invalid scheme }
 *       409: { description: An assessment with saved marks cannot be removed or lowered below a saved mark }
 *
 * /api/v1/grading/presets:
 *   get:
 *     summary: Ready-made schemes (frankvic, ca_exam) (admin)
 *     tags: [Grading]
 *     responses:
 *       200: { description: List of presets }
 *
 * /api/v1/grading/scheme/preset:
 *   post:
 *     summary: Replace the scheme with a preset (admin)
 *     tags: [Grading]
 *     responses:
 *       200: { description: Saved scheme }
 */

import { Router } from "express";
import {
  getSchemeHandler, saveSchemeHandler, presetsHandler, applyPresetHandler,
} from "../controllers/gradingController.js";
import { saveSchemeValidator, presetValidator } from "../validators/gradingValidator.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const router = Router();
router.use(authenticateUser);

router.get("/scheme", authorizeRoles("admin", "teacher"), getSchemeHandler);
router.put("/scheme", authorizeRoles("admin"), saveSchemeValidator, validateRequest, saveSchemeHandler);
router.get("/presets", authorizeRoles("admin"), presetsHandler);
router.post("/scheme/preset", authorizeRoles("admin"), presetValidator, validateRequest, applyPresetHandler);

export default router;
