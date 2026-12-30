/**
 * @swagger
 * /api/v1/school:
 *   get:
 *     summary: The caller's own school details (admin, teacher)
 *     tags: [School]
 *     responses:
 *       200: { description: "name, code, motto, address, phone, email" }
 *   put:
 *     summary: Change motto, address, telephone or email (admin)
 *     description: The name and code are changed by the platform owner only.
 *     tags: [School]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               motto: { type: string }
 *               address: { type: string }
 *               phone: { type: string }
 *               email: { type: string }
 *               cardDesign: { type: string, description: "Id of a ready-made report card template" }
 *     responses:
 *       200: { description: Saved }
 */

import { Router } from "express";
import { body } from "express-validator";
import School from "../models/schoolModel.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const EDITABLE = { motto: 150, address: 200, phone: 50, email: 150, cardDesign: 30 };

const shape = (s) => ({ name: s.name, code: s.code, motto: s.motto, address: s.address, phone: s.phone, email: s.email, cardDesign: s.cardDesign });

const validators = [
  ...Object.entries(EDITABLE).map(([field, max]) =>
    body(field).optional({ values: "null" }).isString().bail().trim().isLength({ max }).withMessage(`${field} must be at most ${max} characters.`)
  ),
  body("cardDesign").optional({ values: "falsy" }).matches(/^[a-z]+$/).withMessage("Unknown report card template."),
  body("email").optional({ values: "falsy" }).isEmail().withMessage("Enter a valid email address."),
];

// always the school of the signed-in user: no school id is ever taken from the request
const handle = (work) => async (req, res, next) => {
  try {
    const school = await School.findByPk(req.user.schoolId);
    if (!school) return res.status(404).json({ success: false, message: "School not found." });
    await work(school, req);
    res.status(200).json({ success: true, data: shape(school) });
  } catch (error) {
    next(error);
  }
};

const router = Router();
router.use(authenticateUser);
router.get("/", authorizeRoles("admin", "teacher"), handle(() => {}));
router.put("/", authorizeRoles("admin"), validators, validateRequest, handle(async (school, req) => {
  const changes = {};
  for (const field of Object.keys(EDITABLE)) {
    if (req.body[field] !== undefined) changes[field] = req.body[field] || null;
  }
  await school.update(changes);
}));

export default router;
