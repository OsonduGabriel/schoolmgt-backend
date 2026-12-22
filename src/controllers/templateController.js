import * as service from "../services/templateService.js";

const ok = (res, data, message, status = 200) => res.status(status).json({ success: true, ...(message ? { message } : {}), data });
const wrap = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (error) { next(error); }
};
const fileOf = (req) => ({ buffer: Buffer.isBuffer(req.body) ? req.body : null, fileName: req.query.fileName });

export const list = wrap(async (req, res) => ok(res, await service.listTemplates()));
export const active = wrap(async (req, res) => ok(res, await service.getActiveTemplate()));
export const inspect = wrap(async (req, res) => ok(res, await service.inspectUpload(fileOf(req))));
export const create = wrap(async (req, res) => ok(res, await service.createTemplate({ ...fileOf(req), name: req.query.name, sheetName: req.query.sheetName }), "Template imported. Check the notes, then make it the active card design.", 201));
export const get = wrap(async (req, res) => ok(res, await service.getTemplate(req.params.id)));
export const sheets = wrap(async (req, res) => ok(res, await service.templateSheets(req.params.id)));
export const reimport = wrap(async (req, res) => ok(res, await service.reimportTemplate(req.params.id, { sheetName: req.body?.sheetName }), "Template imported again."));
export const saveLayout = wrap(async (req, res) => ok(res, await service.saveLayout(req.params.id, req.body?.layout), "Design saved."));
export const rename = wrap(async (req, res) => ok(res, await service.renameTemplate(req.params.id, req.body?.name)));
export const activate = wrap(async (req, res) => ok(res, await service.activateTemplate(req.params.id), "This design is now used for report cards."));
export const deactivate = wrap(async (req, res) => { await service.deactivateTemplates(); ok(res, null, "Report cards use the built-in design again."); });
export const remove = wrap(async (req, res) => { await service.deleteTemplate(req.params.id); ok(res, null, "Template deleted."); });
