import { getSchoolOverview } from "../services/schoolOverviewService.js";
import { getSubjectAnalysis } from "../services/subjectAnalysisService.js";

export const subjects = async (req, res, next) => {
  try {
    const data = await getSubjectAnalysis(req.query, req.user);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const school = async (req, res, next) => {
  try {
    res.status(200).json({ success: true, data: await getSchoolOverview(req.query) });
  } catch (error) {
    next(error);
  }
};
