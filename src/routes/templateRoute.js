/**
 * @swagger
 * /api/v1/templates:
 *   get:
 *     summary: Report card templates of the school (admin)
 *     tags: [Report templates]
 *     responses: { 200: { description: List without layouts } }
 *   post:
 *     summary: Upload an Excel (.xlsx/.xlsm) report card and copy its layout (admin)
 *     description: Send the file itself as the request body (Content-Type application/octet-stream, max 5 MB) with ?fileName=card.xlsx and optional ?name= and ?sheetName=. The file is only a blueprint - its layout, texts, colours and pictures are copied into a layout JSON; formulas and macros are never run. Without sheetName the sheet that looks most like a report card is used.
 *     tags: [Report templates]
 *     parameters:
 *       - { in: query, name: fileName, required: true, schema: { type: string } }
 *       - { in: query, name: name, schema: { type: string } }
 *       - { in: query, name: sheetName, schema: { type: string } }
 *     responses: { 201: { description: Imported (not active yet) }, 400: { description: Not a readable Excel file }, 413: { description: Too large } }
 * /api/v1/templates/inspect:
 *   post:
 *     summary: List the sheets of an Excel file without saving anything (admin)
 *     tags: [Report templates]
 *     responses: { 200: { description: Sheets with a suggestion } }
 * /api/v1/templates/active:
 *   get:
 *     summary: The template used for report cards, or null (admin, teacher, student)
 *     tags: [Report templates]
 *     responses: { 200: { description: Template with layout and picture ids, or null } }
 * /api/v1/templates/deactivate:
 *   post:
 *     summary: Go back to the built-in card design (admin)
 *     tags: [Report templates]
 *     responses: { 200: { description: Done } }
 * /api/v1/templates/{id}:
 *   get: { summary: One template with its layout, notes and pictures (admin), tags: [Report templates], responses: { 200: { description: Template }, 404: { description: Not found } } }
 *   put: { summary: Rename (admin), tags: [Report templates], responses: { 200: { description: Renamed } } }
 *   delete: { summary: Delete the template and its pictures (admin), tags: [Report templates], responses: { 200: { description: Deleted } } }
 * /api/v1/templates/{id}/layout:
 *   put: { summary: "Save the layout after editing it in the card designer; body { layout } (admin)", tags: [Report templates], responses: { 200: { description: Saved }, 400: { description: Not a valid layout } } }
 * /api/v1/templates/{id}/sheets:
 *   get: { summary: Sheets of the stored file (admin), tags: [Report templates], responses: { 200: { description: Sheets } } }
 * /api/v1/templates/{id}/reimport:
 *   post: { summary: "Import another sheet of the stored file; body { sheetName } (admin)", tags: [Report templates], responses: { 200: { description: Template } } }
 * /api/v1/templates/{id}/activate:
 *   post: { summary: Use this design for report cards (admin), tags: [Report templates], responses: { 200: { description: Template } } }
 */

import express, { Router } from "express";
import { param } from "express-validator";
import * as c from "../controllers/templateController.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { validateRequest } from "../middleware/validationMiddleware.js";

const router = Router();
router.use(authenticateUser);

const file = express.raw({ type: () => true, limit: "5mb" });
const id = [param("id").isUUID().withMessage("Invalid template id."), validateRequest];
const admin = authorizeRoles("admin");

router.get("/", admin, c.list);
router.post("/", admin, file, c.create);
router.post("/inspect", admin, file, c.inspect);
router.get("/active", authorizeRoles("admin", "teacher", "student"), c.active);
router.post("/deactivate", admin, c.deactivate);
router.get("/:id", admin, id, c.get);
router.put("/:id", admin, id, c.rename);
router.delete("/:id", admin, id, c.remove);
router.put("/:id/layout", admin, id, c.saveLayout);
router.get("/:id/sheets", admin, id, c.sheets);
router.post("/:id/reimport", admin, id, c.reimport);
router.post("/:id/activate", admin, id, c.activate);

export default router;
