import { getConductClasses, getConductSheet, saveConduct } from "../services/conductService.js";

export const listClasses = async (req, res, next) => {
  try {
    res.status(200).json({ success: true, data: await getConductClasses(req.user) });
  } catch (error) {
    next(error);
  }
};

export const getSheet = async (req, res, next) => {
  try {
    const { classId, term, session } = req.query;
    res.status(200).json({ success: true, data: await getConductSheet({ classId, term, session }, req.user) });
  } catch (error) {
    next(error);
  }
};

export const save = async (req, res, next) => {
  try {
    const data = await saveConduct(req.body, req.user);
    res.status(200).json({ success: true, message: "Discipline and attendance saved.", data });
  } catch (error) {
    next(error);
  }
};
