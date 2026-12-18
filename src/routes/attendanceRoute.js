/**
 * @swagger
 * tags:
 *   - name: Attendance
 *     description: Student attendance management
 *
 * /api/v1/attendance:
 *   post:
 *     summary: Mark student attendance
 *     description: Mark a student's attendance for a specific date. A student cannot have more than one attendance record for the same date.
 *     tags:
 *       - Attendance
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateAttendance'
 *     responses:
 *       201:
 *         description: Attendance marked successfully
 *       400:
 *         description: Invalid attendance data
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators and teachers can mark attendance; a teacher must be assigned to the student's class
 *       404:
 *         description: Student not found
 *       409:
 *         description: Attendance has already been marked for this student on the selected date
 *
 *   get:
 *     summary: Get attendance records
 *     description: Retrieve attendance records with student information. Optionally filter by class and/or date.
 *     tags:
 *       - Attendance
 *     parameters:
 *       - name: classId
 *         in: query
 *         required: false
 *         description: Only records for students in this class
 *         schema:
 *           type: string
 *           format: uuid
 *       - name: date
 *         in: query
 *         required: false
 *         description: Only records for this date (YYYY-MM-DD)
 *         schema:
 *           type: string
 *           format: date
 *     responses:
 *       200:
 *         description: Attendance records retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators and teachers can view attendance; a teacher can only request classes they are assigned to (without classId a teacher receives only their own classes' records)
 *
 * /api/v1/attendance/bulk:
 *   post:
 *     summary: Mark attendance for many students
 *     description: Create or update attendance for several students on one date in a single atomic request. Existing records for that date are updated, missing ones are created.
 *     tags:
 *       - Attendance
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [date, records]
 *             properties:
 *               date:
 *                 type: string
 *                 format: date
 *                 example: 2026-12-04
 *               records:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 200
 *                 items:
 *                   type: object
 *                   required: [studentId, status]
 *                   properties:
 *                     studentId:
 *                       type: string
 *                       format: uuid
 *                     status:
 *                       type: string
 *                       enum: [Present, Absent, Late]
 *     responses:
 *       200:
 *         description: Attendance saved. Returns counts of created, updated and unchanged records.
 *       400:
 *         description: Invalid attendance data
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators and teachers can mark attendance; for a teacher, every student must be in an assigned class (otherwise nothing is saved)
 *       404:
 *         description: One or more students not found
 *
 * /api/v1/attendance/me:
 *   get:
 *     summary: Get the logged-in student's own attendance
 *     description: Returns the attendance history of the student linked to the logged-in account, newest first. Student role only.
 *     tags:
 *       - Attendance
 *     responses:
 *       200:
 *         description: Attendance retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only students can use this endpoint
 *       404:
 *         description: No student record is linked to this account
 *
 * /api/v1/attendance/student/{studentId}:
 *   get:
 *     summary: Get attendance history for a student
 *     description: Retrieve all attendance records belonging to a specific student.
 *     tags:
 *       - Attendance
 *     parameters:
 *       - name: studentId
 *         in: path
 *         required: true
 *         description: Student UUID
 *         schema:
 *           type: string
 *           format: uuid
 *         example: 1331a0ec-f6a4-4814-9a0f-d42114593cf0
 *     responses:
 *       200:
 *         description: Student attendance history retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators and teachers can view attendance; a teacher must be assigned to the student's class
 *       404:
 *         description: Student not found
 *
 * /api/v1/attendance/{id}:
 *   get:
 *     summary: Get attendance record by ID
 *     description: Retrieve a specific attendance record.
 *     tags:
 *       - Attendance
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Attendance record UUID
 *         schema:
 *           type: string
 *           format: uuid
 *         example: 4d7e8f21-6a3b-4f9c-b5d2-123456789abc
 *     responses:
 *       200:
 *         description: Attendance record retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators and teachers can view attendance; a teacher must be assigned to the student's class
 *       404:
 *         description: Attendance record not found
 *
 *   put:
 *     summary: Update an attendance record
 *     description: Update the date or attendance status of an existing attendance record.
 *     tags:
 *       - Attendance
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Attendance record UUID
 *         schema:
 *           type: string
 *           format: uuid
 *         example: 4d7e8f21-6a3b-4f9c-b5d2-123456789abc
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateAttendance'
 *     responses:
 *       200:
 *         description: Attendance updated successfully
 *       400:
 *         description: Invalid attendance data
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators and teachers can update attendance; a teacher must be assigned to the student's class
 *       404:
 *         description: Attendance record not found
 *
 *   delete:
 *     summary: Delete an attendance record
 *     description: Delete an attendance record. Only administrators can perform this action.
 *     tags:
 *       - Attendance
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: Attendance record UUID
 *         schema:
 *           type: string
 *           format: uuid
 *         example: 4d7e8f21-6a3b-4f9c-b5d2-123456789abc
 *     responses:
 *       200:
 *         description: Attendance record deleted successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators can delete attendance
 *       404:
 *         description: Attendance record not found
 */

import { Router } from "express";

import {
  create,
  createBulk,
  getAll,
  getById,
  getByStudent,
  getMine,
  update,
  remove,
} from "../controllers/attendanceController.js";

import {
  createAttendanceValidator,
  updateAttendanceValidator,
  bulkAttendanceValidator,
  attendanceFilterValidator,
} from "../validators/attendanceValidator.js";

import { validateRequest } from "../middleware/validationMiddleware.js";

import { authenticateUser } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = Router();


// Mark attendance
router.post(
  "/",
  authenticateUser,
  authorizeRoles("admin", "teacher"),
  createAttendanceValidator,
  validateRequest,
  create
);

// Mark attendance for many students on one date
router.post(
  "/bulk",
  authenticateUser,
  authorizeRoles("admin", "teacher"),
  bulkAttendanceValidator,
  validateRequest,
  createBulk
);

// Get attendance records (optional ?classId= and ?date= filters)
router.get(
  "/",
  authenticateUser,
  authorizeRoles("admin", "teacher"),
  attendanceFilterValidator,
  validateRequest,
  getAll
);

// Get the logged-in student's own attendance (must stay above "/:id")
router.get(
  "/me",
  authenticateUser,
  authorizeRoles("student"),
  getMine
);

// Get attendance history for a student
router.get(
  "/student/:studentId",
  authenticateUser,
  authorizeRoles("admin", "teacher"),
  getByStudent
);

// Get attendance by ID
router.get(
  "/:id",
  authenticateUser,
  authorizeRoles("admin", "teacher"),
  getById
);

// Update attendance
router.put(
  "/:id",
  authenticateUser,
  authorizeRoles("admin", "teacher"),
  updateAttendanceValidator,
  validateRequest,
  update
);

// Delete attendance (admin only)
router.delete(
  "/:id",
  authenticateUser,
  authorizeRoles("admin"),
  remove
);

export default router;

