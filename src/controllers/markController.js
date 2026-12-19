import { getMarksSheet, saveMarksBulk, getClassSummary } from "../services/markService.js";

export const sheet = async (req, res, next) => {
  try {
    const data = await getMarksSheet(req.query, req.user);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const bulk = async (req, res, next) => {
  try {
    const data = await saveMarksBulk(req.body, req.user);
    res.status(200).json({ success: true, message: "Marks saved.", data });
  } catch (error) {
    next(error);
  }
};

export const summary = async (req, res, next) => {
  try {
    const data = await getClassSummary(req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};
