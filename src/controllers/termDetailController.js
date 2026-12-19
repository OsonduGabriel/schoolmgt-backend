import { getTermDetail, saveTermDetail } from "../services/termDetailService.js";

export const getDetail = async (req, res, next) => {
  try {
    const { term, session } = req.query;
    res.status(200).json({ success: true, data: await getTermDetail(term, session) });
  } catch (error) {
    next(error);
  }
};

export const saveDetail = async (req, res, next) => {
  try {
    const data = await saveTermDetail(req.body);
    res.status(200).json({ success: true, message: "Term details saved.", data });
  } catch (error) {
    next(error);
  }
};
