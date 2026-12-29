import { getSubjectAnalysis } from "../services/subjectAnalysisService.js";

export const subjects = async (req, res, next) => {
  try {
    const data = await getSubjectAnalysis(req.query, req.user);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};
