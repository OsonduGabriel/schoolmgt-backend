import { loginLimiter } from "../middleware/loginLimiter.js"
/**
 * @swagger
 * tags:
 *   - name: Authentication
 *     description: Login and password management. Accounts are created by the super admin and by school admins; there is no public registration.
 *
 * /api/v1/auth/login:
 *   post:
 *     summary: Login a user
 *     description: Authenticates an existing user and returns a JWT token.
 *     tags:
 *       - Authentication
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: jane.smith@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 example: Password123
 *     responses:
 *       200:
 *         description: Login successful
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Login successful.
 *                 data:
 *                   type: object
 *                   properties:
 *                     user:
 *                       $ref: '#/components/schemas/User'
 *                     school:
 *                       type: object
 *                       nullable: true
 *                       description: The user's school (null for the super admin)
 *                       properties:
 *                         id:
 *                           type: string
 *                           format: uuid
 *                         name:
 *                           type: string
 *                         code:
 *                           type: string
 *                     token:
 *                       type: string
 *                       example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *       401:
 *         description: Invalid email or password
 *       403:
 *         description: The user's school is suspended or the account is not attached to a school
 *
 * /api/v1/auth/password:
 *   put:
 *     summary: Change your own password
 *     tags:
 *       - Authentication
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - currentPassword
 *               - newPassword
 *             properties:
 *               currentPassword:
 *                 type: string
 *                 format: password
 *               newPassword:
 *                 type: string
 *                 format: password
 *                 minLength: 8
 *     responses:
 *       200:
 *         description: Password changed
 *       400:
 *         description: Wrong current password or invalid new password
 *       401:
 *         description: Authentication required
 */

import express from "express"
import { login, updatePassword } from "../controllers/authController.js"
import { loginValidator, changePasswordValidator } from "../validators/authValidator.js"
import { validateRequest } from "../middleware/validationMiddleware.js"
import { authenticateUser } from "../middleware/authMiddleware.js"

const route = express.Router()

//login as a user
route.post("/login", loginValidator, validateRequest, loginLimiter, login)

//change your own password
route.put("/password", authenticateUser, changePasswordValidator, validateRequest, updatePassword)

export default route
