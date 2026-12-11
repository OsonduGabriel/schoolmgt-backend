import {
  assignTeacher,
  listAssignments,
  removeAssignment,
  getAssignmentsForUser,
} from "../services/teachingAssignmentService.js";

// Give a teacher a subject in one or more classes (admin)
export const create = async (req, res, next) => {
  try {
    const { teacherId, subjectId, classIds } = req.body;
    const data = await assignTeacher({ teacherId, subjectId, classIds });
    return res.status(201).json({ success: true, message: "Teaching assignment saved.", count: data.length, data });
  } catch (error) {
    next(error);
  }
};

// List assignments, optionally filtered by teacherId, subjectId or classId (admin)
export const getAll = async (req, res, next) => {
  try {
    const { teacherId, subjectId, classId } = req.query;
    const data = await listAssignments({ teacherId, subjectId, classId });
    return res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    next(error);
  }
};

// Remove one assignment (admin)
export const remove = async (req, res, next) => {
  try {
    await removeAssignment(req.params.id);
    return res.status(200).json({ success: true, message: "Assignment removed." });
  } catch (error) {
    next(error);
  }
};

// The logged-in teacher's own assignments
export const mine = async (req, res, next) => {
  try {
    const data = await getAssignmentsForUser(req.user.id);
    return res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    next(error);
  }
};
