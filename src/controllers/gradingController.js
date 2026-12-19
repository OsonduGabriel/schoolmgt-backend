import {
  getScheme, saveScheme, applyPreset, listPresets,
  listClassSubjects, saveClassSubjects, copyClassSubjects,
} from "../services/gradingService.js";

const wrap = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

export const getSchemeHandler = wrap(async (req, res) => {
  res.status(200).json({ success: true, data: await getScheme() });
});

export const saveSchemeHandler = wrap(async (req, res) => {
  const data = await saveScheme(req.body);
  res.status(200).json({ success: true, message: "Grading scheme saved.", data });
});

export const presetsHandler = wrap(async (req, res) => {
  res.status(200).json({ success: true, data: listPresets() });
});

export const applyPresetHandler = wrap(async (req, res) => {
  const data = await applyPreset(req.body.preset);
  res.status(200).json({ success: true, message: "Preset applied.", data });
});

export const listClassSubjectsHandler = wrap(async (req, res) => {
  res.status(200).json({ success: true, data: await listClassSubjects(req.params.id) });
});

export const saveClassSubjectsHandler = wrap(async (req, res) => {
  const data = await saveClassSubjects(req.params.id, req.body.subjects);
  res.status(200).json({ success: true, message: "Class subjects saved.", data });
});

export const copyClassSubjectsHandler = wrap(async (req, res) => {
  const data = await copyClassSubjects(req.params.id, req.body.fromClassId);
  res.status(200).json({ success: true, message: "Class subjects copied.", data });
});
