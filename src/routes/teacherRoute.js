/**
 * @swagger
 * tags:
 *   - name: Teachers
 *     description: Teacher management
 *
 * /api/v1/teachers:
 *   get:
 *     summary: Get all teachers
 *     description: Retrieve all teacher profiles with their linked user information.
 *     tags:
 *       - Teachers
 *     parameters:
 *       - name: page
 *         in: query
 *         required: false
 *         description: Page number
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         example: 1
 *
 *       - name: limit
 *         in: query
 *         required: false
 *         description: Number of teachers per page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 20
 *         example: 20
 *
 *     responses:
 *       200:
 *         description: Teachers retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: User is not authorized
 *
 *   post:
 *     summary: Create a teacher profile
 *     description: Creates a teacher profile and links it to an existing user account.
 *     tags:
 *       - Teachers
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateTeacher'
 *     responses:
 *       201:
 *         description: Teacher created successfully
 *       400:
 *         description: Invalid teacher data
 *       404:
 *         description: Linked user account not found
 *       409:
 *         description: User already has a teacher profile or staff ID/phone already exists
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators can create teachers
 *
 * /api/v1/teachers/{id}:
 *   get:
 *     summary: Get a teacher by ID
 *     description: Retrieve a teacher profile and its linked user information.
 *     tags:
 *       - Teachers
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Teacher UUID
 *         schema:
 *           type: string
 *           format: uuid
 *         example: fd00673d-8d02-443b-8d97-7bf11eb318eb
 *     responses:
 *       200:
 *         description: Teacher retrieved successfully
 *       404:
 *         description: Teacher not found
 *       401:
 *         description: Authentication required
 *       403:
 *         description: User is not authorized
 *
 *   put:
 *     summary: Update a teacher
 *     description: Update an existing teacher profile.
 *     tags:
 *       - Teachers
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Teacher UUID
 *         schema:
 *           type: string
 *           format: uuid
 *         example: fd00673d-8d02-443b-8d97-7bf11eb318eb
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateTeacher'
 *     responses:
 *       200:
 *         description: Teacher updated successfully
 *       400:
 *         description: Invalid teacher data
 *       404:
 *         description: Teacher not found
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators can update teachers
 *
 *   delete:
 *     summary: Delete a teacher
 *     description: Deletes a teacher profile.
 *     tags:
 *       - Teachers
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Teacher UUID
 *         schema:
 *           type: string
 *           format: uuid
 *         example: fd00673d-8d02-443b-8d97-7bf11eb318eb
 *     responses:
 *       200:
 *         description: Teacher deleted successfully
 *       404:
 *         description: Teacher not found
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators can delete teachers
 *
 * /api/v1/teachers/with-account:
 *   post:
 *     summary: Create a teacher together with their login (admin)
 *     description: >
 *       Creates the login (role teacher) and the teacher profile in one step, and
 *       optionally their first subjects and classes. The generated password is
 *       returned once in data.account.temporaryPassword.
 *     tags:
 *       - Teachers
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateTeacherWithAccount'
 *     responses:
 *       201:
 *         description: Teacher and login created
 *       409:
 *         description: Staff ID, phone or login email already in use
 *
 * /api/v1/teachers/me/assignments:
 *   get:
 *     summary: The logged-in teacher's subjects and classes
 *     tags:
 *       - Teachers
 *     responses:
 *       200:
 *         description: The teacher's teaching assignments
 */

import express from "express";
import {
  create,
  getAll,
  getById,
  update,
  remove,
  createWithAccount
} from "../controllers/teacherController.js";
import {
  createTeacherValidator,
  updateTeacherValidator,
  createTeacherWithAccountValidator,
  idParamValidator
} from "../validators/teacherValidator.js";
import { validateRequest } from "../middleware/validationMiddleware.js";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { mine as myAssignments } from "../controllers/assignmentController.js";

const router = express.Router();

// Protect all teacher routes
router.use(authenticateUser);

// Get all teachers and create a teacher
router
  .route("/")
  .get(
    authorizeRoles("admin", "teacher"),
    getAll
  )
  .post(
    authorizeRoles("admin"),
    createTeacherValidator,
    validateRequest,
    create
  );

// Create a teacher together with a login (admin)
router.post(
  "/with-account",
  authorizeRoles("admin"),
  createTeacherWithAccountValidator,
  validateRequest,
  createWithAccount
);

// The logged-in teacher's own subjects and classes (must stay above "/:id")
router.get("/me/assignments", authorizeRoles("teacher"), myAssignments);

// Get, update and delete a teacher
router
  .route("/:id")
  .get(
    authorizeRoles("admin", "teacher"),
    idParamValidator,
    validateRequest,
    getById
  )
  .put(
    authorizeRoles("admin"),
    updateTeacherValidator,
    validateRequest,
    update
  )
  .delete(
    authorizeRoles("admin"),
    idParamValidator,
    validateRequest,
    remove
  );

export default router;

