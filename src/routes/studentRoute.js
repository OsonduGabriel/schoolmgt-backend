/**
 * @swagger
 * tags:
 *   - name: Students
 *     description: Student management
 *
 * /api/v1/students:
 *   get:
 *     summary: Get all students
 *     description: Retrieve all students.
 *     tags:
 *       - Students
 *     responses:
 *       200:
 *         description: Students retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: User is not authorized
 *
 *   post:
 *     summary: Create a new student
 *     description: Creates a new student record.
 *     tags:
 *       - Students
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateStudent'
 *     responses:
 *       201:
 *         description: Student created successfully
 *       400:
 *         description: Invalid student data
 *       409:
 *         description: Admission number already exists
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators can create students
 *
 * /api/v1/students/me:
 *   get:
 *     summary: Get the logged-in student's own record
 *     description: Returns the student linked to the logged-in account, including the class name. Student role only.
 *     tags:
 *       - Students
 *     responses:
 *       200:
 *         description: Student retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only students can use this endpoint
 *       404:
 *         description: No student record is linked to this account
 *
 * /api/v1/students/{id}/link-account:
 *   put:
 *     summary: Link a student to a user account
 *     description: Admin only. Connects the student to an existing user with the student role, matched by email.
 *     tags:
 *       - Students
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       200:
 *         description: Account linked
 *       400:
 *         description: Invalid email, or the account does not have the student role
 *       404:
 *         description: Student or user account not found
 *       409:
 *         description: Account or student already linked
 *   delete:
 *     summary: Unlink a student from its user account
 *     description: Admin only.
 *     tags:
 *       - Students
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Account unlinked
 *       404:
 *         description: Student not found
 *
 * /api/v1/students/with-account:
 *   post:
 *     summary: Create a student together with their login
 *     description: Admin only. Creates the student record and a student login (using the student's email) in one transaction. If no password is sent, one is generated and returned once as account.temporaryPassword.
 *     tags:
 *       - Students
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [firstName, lastName, gender, dateOfBirth, admissionNumber, classId, email]
 *             properties:
 *               firstName: { type: string }
 *               lastName: { type: string }
 *               gender: { type: string, enum: [Male, Female] }
 *               dateOfBirth: { type: string, format: date }
 *               admissionNumber: { type: string }
 *               classId: { type: string, format: uuid }
 *               email: { type: string, format: email }
 *               password: { type: string, minLength: 8 }
 *     responses:
 *       201:
 *         description: Student and login created
 *       400:
 *         description: Invalid data
 *       404:
 *         description: Class not found in this school
 *       409:
 *         description: Admission number, student email or login email already exists
 *
 * /api/v1/students/{id}/create-account:
 *   post:
 *     summary: Give an existing student a login
 *     description: Admin only. Uses the student's email as the login email. Optional body password; otherwise one is generated and returned once.
 *     tags:
 *       - Students
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Login created and linked
 *       404:
 *         description: Student not found in this school
 *       409:
 *         description: Student already has a login, or the email is already used by another login
 *
 * /api/v1/students/search:
 *   get:
 *     summary: Search students
 *     description: Search students by first name or last name.
 *     tags:
 *       - Students
 *     parameters:
 *       - name: keyword
 *         in: query
 *         required: true
 *         description: Name or part of a student's name
 *         schema:
 *           type: string
 *         example: John
 *     responses:
 *       200:
 *         description: Matching students retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: User is not authorized
 *
 * /api/v1/students/class/{classId}:
 *   get:
 *     summary: Get students by class
 *     description: Retrieve all students belonging to a specific class.
 *     tags:
 *       - Students
 *     parameters:
 *       - name: classId
 *         in: path
 *         required: true
 *         description: Id of the class
 *         schema:
 *           type: string
 *         format: uuid
 *         example: 1331a0ec-f6a4-4814-9a0f-d42114593cf0
 *     responses:
 *       200:
 *         description: Students retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: User is not authorized
 *
 * /api/v1/students/{id}:
 *   get:
 *     summary: Get a student by ID
 *     tags:
 *       - Students
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Student UUID
 *         schema:
 *           type: string
 *           format: uuid
 *         example: 1331a0ec-f6a4-4814-9a0f-d42114593cf0
 *     responses:
 *       200:
 *         description: Student retrieved successfully
 *       404:
 *         description: Student not found
 *       401:
 *         description: Authentication required
 *       403:
 *         description: User is not authorized
 *
 *   put:
 *     summary: Update a student
 *     tags:
 *       - Students
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Student UUID
 *         schema:
 *           type: string
 *           format: uuid
 *         example: 1331a0ec-f6a4-4814-9a0f-d42114593cf0
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateStudent'
 *     responses:
 *       200:
 *         description: Student updated successfully
 *       400:
 *         description: Invalid student data
 *       404:
 *         description: Student not found
 *       401:
 *         description: Authentication required
 *       403:
 *         description: User is not authorized
 *
 *   delete:
 *     summary: Delete a student
 *     tags:
 *       - Students
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Student UUID
 *         schema:
 *           type: string
 *           format: uuid
 *         example: 1331a0ec-f6a4-4814-9a0f-d42114593cf0
 *     responses:
 *       200:
 *         description: Student deleted successfully
 *       404:
 *         description: Student not found
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators can delete students
 */

import { Router } from "express";

import {
  create,
  getAll,
  getById,
  update,
  remove,
  search,
  filterByClass,
  getMe,
  linkAccount,
  unlinkAccount,
  createWithAccount,
  createAccount
} from "../controllers/studentController.js";

import {
  createStudentValidator,
  updateStudentValidator
} from "../validators/studentValidator.js";

import {
  linkAccountValidator,
  unlinkAccountValidator,
  createStudentWithAccountValidator,
  createAccountValidator
} from "../validators/studentAccountValidator.js";

import { protectStudentAccountField } from "../middleware/protectStudentAccountField.js";

import { validateRequest } from "../middleware/validationMiddleware.js";

import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const route = Router();


// Create a student (admin only)
route.post(
  "/",
  authenticateUser,
  authorizeRoles("admin"),
  protectStudentAccountField,
  createStudentValidator,
  validateRequest,
  create
);

// Get all students (admin & teacher)
route.get(
  "/",
  authenticateUser,
  authorizeRoles("admin", "teacher"),
  getAll
);

// Search students by name
route.get(
  "/search",
  authenticateUser,
  authorizeRoles("admin", "teacher"),
  search
);

// Filter students by class
route.get(
  "/class/:classId",
  authenticateUser,
  authorizeRoles("admin", "teacher"),
  filterByClass
);

// Get the logged-in student's own record (must stay above "/:id")
route.get(
  "/me",
  authenticateUser,
  authorizeRoles("student"),
  getMe
);

// Link a student record to a user account (admin only)
route.put(
  "/:id/link-account",
  authenticateUser,
  authorizeRoles("admin"),
  linkAccountValidator,
  validateRequest,
  linkAccount
);

// Unlink a student record from its user account (admin only)
route.delete(
  "/:id/link-account",
  authenticateUser,
  authorizeRoles("admin"),
  unlinkAccountValidator,
  validateRequest,
  unlinkAccount
);

// Create a student together with their login (admin only)
route.post(
  "/with-account",
  authenticateUser,
  authorizeRoles("admin"),
  protectStudentAccountField,
  createStudentWithAccountValidator,
  validateRequest,
  createWithAccount
);

// Give an existing student a login, using the student's email (admin only)
route.post(
  "/:id/create-account",
  authenticateUser,
  authorizeRoles("admin"),
  createAccountValidator,
  validateRequest,
  createAccount
);

// Get one student
route.get(
  "/:id",
  authenticateUser,
  authorizeRoles("admin", "teacher"),
  getById
);

// Update student (admin only: registration details such as class and repeater)
route.put(
  "/:id",
  authenticateUser,
  authorizeRoles("admin"),
  protectStudentAccountField,
  updateStudentValidator,
  validateRequest,
  update
);

// Delete student (admin only)
route.delete(
  "/:id",
  authenticateUser,
  authorizeRoles("admin"),
  remove
);

export default route;

