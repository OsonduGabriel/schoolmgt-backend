import {
  createStudent,
  getAllStudents,
  getStudentById,
  updateStudent,
  deleteStudent,
  searchStudents,
  getStudentsByClass
} from "../services/studentService.js";

import {
  getStudentByUserId,
  linkStudentAccount,
  unlinkStudentAccount,
  createStudentWithAccount,
  createAccountForStudent,
} from "../services/studentAccountService.js";

// Create a new student
export const create = async (req, res, next) => {
  try {
    const student = await createStudent(req.body);

    return res.status(201).json({
      success: true,
      message: "Student created successfully.",
      data: student,
    });
  } catch (error) {
    next(error);
  }
};

// Get all students
export const getAll = async (req, res, next) => {
  try {
    const students = await getAllStudents();

    return res.status(200).json({
      success: true,
      data: students,
    });
  } catch (error) {
    next(error);
  }
};

// Get a student by ID
export const getById = async (req, res, next) => {
  try {
    const student = await getStudentById(req.params.id);

    if (!student) {
      const error = new Error("Student not found.");
      error.statusCode = 404;
      throw error;
    }

    return res.status(200).json({
      success: true,
      data: student
    });
  } catch (error) {
    next(error);
  }
};

// Update a student
export const update = async (req, res, next) => {
  try {
    const student = await updateStudent(req.params.id, req.body);

    return res.status(200).json({
      success: true,
      message: "Student updated successfully.",
      data: student,
    });
  } catch (error) {
    next(error);
  }
};

// Delete a student
export const remove = async (req, res, next) => {
  try {
    await deleteStudent(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Student deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// Search students by name
export const search = async (req, res, next) => {
  try {
    const students = await searchStudents(req.query.keyword);

    return res.status(200).json({
      success: true,
      data: students,
    });
  } catch (error) {
    next(error);
  }
};

// Filter students by class
export const filterByClass = async (req, res, next) => {
  try {
    const students = await getStudentsByClass(req.params.classId);

    return res.status(200).json({
      success: true,
      data: students,
    });
  } catch (error) {
    next(error);
  }
};

// Get the student record of the logged-in student
export const getMe = async (req, res, next) => {
  try {
    const student = await getStudentByUserId(req.user.id);

    if (!student) {
      const error = new Error(
        "No student record is linked to this account yet. Please contact the school administrator."
      );
      error.statusCode = 404;
      throw error;
    }

    return res.status(200).json({
      success: true,
      data: student,
    });
  } catch (error) {
    next(error);
  }
};

// Link a student record to a user account (admin)
export const linkAccount = async (req, res, next) => {
  try {
    const student = await linkStudentAccount(req.params.id, req.body.email);

    return res.status(200).json({
      success: true,
      message: "Account linked successfully.",
      data: student,
    });
  } catch (error) {
    next(error);
  }
};

// Unlink a student record from its account (admin)
export const unlinkAccount = async (req, res, next) => {
  try {
    const student = await unlinkStudentAccount(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Account unlinked successfully.",
      data: student,
    });
  } catch (error) {
    next(error);
  }
};

// Create a student together with a login (admin)
export const createWithAccount = async (req, res, next) => {
  try {
    const result = await createStudentWithAccount(req.body);

    return res.status(201).json({
      success: true,
      message: "Student and login created successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// Give an existing student a login (admin)
export const createAccount = async (req, res, next) => {
  try {
    const result = await createAccountForStudent(req.params.id, req.body.password, req.body.email);

    return res.status(201).json({
      success: true,
      message: "Login created successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
