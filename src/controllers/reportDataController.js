import { getStudentReportData, getClassReportData } from "../services/reportDataService.js";

export const studentData = async (req, res, next) => {
  try {
    const { studentId, term, session } = req.params;
    const data = await getStudentReportData(studentId, term, session);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const classData = async (req, res, next) => {
  try {
    const { classId, term, session } = req.query;
    const data = await getClassReportData(classId, term, session);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};
