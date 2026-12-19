import {
  recordResult,
  getResultById,
  updateResult,
  deleteResult,
  getStudentTranscript,
  generateReportCard,
  getMarksSheet,
  saveMarksBulk,
  getClassSummary,
  getRemarksSheet,
  saveRemarksBulk
} from "../services/resultService.js";

// Record a student's result
export const create = async (req, res, next) => {
  try {
    const result = await recordResult(req.body, req.user);

    return res.status(201).json({
      success: true,
      message: "Result recorded successfully.",
      data: result
    });
  } catch (error) {
    next(error);
  }
};

// Get result by ID
export const getById = async (req, res, next) => {
  try {
    const result = await getResultById(req.params.id);

    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

// Update a result
export const update = async (req, res, next) => {
  try {
    const result = await updateResult(req.params.id, req.body, req.user);

    return res.status(200).json({
      success: true,
      message: "Result updated successfully.",
      data: result
    });
  } catch (error) {
    next(error);
  }
};

// Delete a result
export const remove = async (req, res, next) => {
  try {
    await deleteResult(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Result deleted successfully."
    });
  } catch (error) {
    next(error);
  }
};

// Get a student's transcript
export const getTranscript = async (req, res, next) => {
  try {
    const transcript = await getStudentTranscript(req.params.studentId);

    return res.status(200).json({
      success: true,
      data: transcript
    });
  } catch (error) {
    next(error);
  }
};

// Generate a student's report card
export const getReportCard = async (req, res, next) => {
  try {
    const { studentId, term, session } = req.params;
    const notify = req.query.notify === "true";

    const reportCard = await generateReportCard(studentId, term, session, { notify });

    return res.status(200).json({
      success: true,
      data: reportCard
    });
  } catch (error) {
    next(error);
  }
};

// Marks-entry sheet for one class, subject, term and session
export const sheet = async (req, res, next) => {
  try {
    const { classId, subjectId, term, session } = req.query;
    const data = await getMarksSheet({ classId, subjectId, term, session }, req.user);

    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

// Save many students' marks for one subject at once
export const bulk = async (req, res, next) => {
  try {
    const { classId, subjectId, term, session, records } = req.body;
    const data = await saveMarksBulk({ classId, subjectId, term, session, records }, req.user);

    return res.status(200).json({ success: true, message: "Marks saved.", data });
  } catch (error) {
    next(error);
  }
};

// Class results with totals, averages and positions
export const classSummary = async (req, res, next) => {
  try {
    const { classId, term, session } = req.query;
    const data = await getClassSummary({ classId, term, session });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

// Report card remarks of a class for one term and session
export const remarksSheet = async (req, res, next) => {
  try {
    const { classId, term, session } = req.query;
    const data = await getRemarksSheet({ classId, term, session }, req.user);

    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

// Save teacher / principal remarks for (part of) a class
export const saveRemarks = async (req, res, next) => {
  try {
    const { classId, term, session, records } = req.body;
    const data = await saveRemarksBulk({ classId, term, session, records }, req.user);

    return res.status(200).json({ success: true, message: "Remarks saved.", data });
  } catch (error) {
    next(error);
  }
};
