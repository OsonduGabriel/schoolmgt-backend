import {
  createAttendance,
  getAllAttendance,
  bulkMarkAttendance,
  getAttendanceById,
  getAttendanceByStudent,
  getAttendanceForUser,
  updateAttendance,
  deleteAttendance,
} from "../services/attendanceService.js";

// Mark attendance
export const create = async (req, res, next) => {
  try {
    const attendance = await createAttendance(req.body, req.user);

    return res.status(201).json({
      success: true,
      message: "Attendance marked successfully.",
      data: attendance,
    });
  } catch (error) {
    next(error);
  }
};

// Mark attendance for many students on one date
export const createBulk = async (req, res, next) => {
  try {
    const summary = await bulkMarkAttendance(req.body, req.user);

    return res.status(200).json({
      success: true,
      message: "Attendance saved successfully.",
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};

// Get attendance records (optional ?classId= and ?date= filters)
export const getAll = async (req, res, next) => {
  try {
    const attendance = await getAllAttendance(
      { classId: req.query.classId, date: req.query.date },
      req.user
    );

    return res.status(200).json({
      success: true,
      data: attendance,
    });
  } catch (error) {
    next(error);
  }
};

// Get attendance by ID
export const getById = async (req, res, next) => {
  try {
    const attendance = await getAttendanceById(req.params.id, req.user);

    if (!attendance) {
      const error = new Error("Attendance record not found.");
      error.statusCode = 404;
      throw error;
    }

    return res.status(200).json({
      success: true,
      data: attendance,
    });
  } catch (error) {
    next(error);
  }
};

// Get attendance history for a student
export const getByStudent = async (req, res, next) => {
  try {
    const attendance = await getAttendanceByStudent(req.params.studentId, req.user);

    return res.status(200).json({
      success: true,
      data: attendance,
    });
  } catch (error) {
    next(error);
  }
};

// Update attendance
export const update = async (req, res, next) => {
  try {
    const attendance = await updateAttendance(req.params.id, req.body, req.user);

    return res.status(200).json({
      success: true,
      message: "Attendance updated successfully.",
      data: attendance,
    });
  } catch (error) {
    next(error);
  }
};

// Delete attendance
export const remove = async (req, res, next) => {
  try {
    await deleteAttendance(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Attendance record deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// Get the logged-in student's own attendance history
export const getMine = async (req, res, next) => {
  try {
    const attendance = await getAttendanceForUser(req.user.id);

    return res.status(200).json({
      success: true,
      data: attendance,
    });
  } catch (error) {
    next(error);
  }
};
