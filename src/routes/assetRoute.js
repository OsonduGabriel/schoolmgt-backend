/**
 * @swagger
 * /api/v1/assets:
 *   get:
 *     summary: Pictures of the school (admin, teacher, student)
 *     tags: [Report templates]
 *     responses: { 200: { description: Picture list without the image data } }
 *   post:
 *     summary: Upload the school's logo, crest, signature or stamp (admin)
 *     description: Send the image as the request body (max 2 MB; PNG, JPEG, GIF or WebP) with ?kind=logo|crest|signature|stamp|other. A new logo, crest, signature or stamp replaces the old one.
 *     tags: [Report templates]
 *     parameters:
 *       - { in: query, name: kind, required: true, schema: { type: string, enum: [logo, crest, signature, stamp, other] } }
 *       - { in: query, name: name, schema: { type: string } }
 *     responses: { 201: { description: Saved }, 400: { description: Not an accepted image } }
 * /api/v1/assets/{id}/content:
 *   get: { summary: The image itself (admin, teacher, student), tags: [Report templates], responses: { 200: { description: Image bytes } } }
 * /api/v1/assets/{id}:
 *   delete: { summary: Delete a picture that is not part of a template (admin), tags: [Report templates], responses: { 200: { description: Deleted } } }
 */

import express, { Router } from "express";
import { param } from "express-validator";
import * as c from "../controllers/assetController.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const router = Router();
router.use(authenticateUser);

const id = [param("id").isUUID().withMessage("Invalid picture id."), validateRequest];
const any = authorizeRoles("admin", "teacher", "student");

router.get("/", any, c.list);
router.post("/", authorizeRoles("admin"), express.raw({ type: () => true, limit: "3mb" }), c.create);
router.get("/:id/content", any, id, c.content);
router.delete("/:id", authorizeRoles("admin"), id, c.remove);

export default router;
