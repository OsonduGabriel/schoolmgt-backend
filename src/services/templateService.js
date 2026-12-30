import { repairLayout } from "../importer/repairLayout.js";
import sequelize from "../config/database.js";
import { ReportTemplate, SchoolAsset, School } from "../models/index.js";
import { getTenant } from "../utils/tenantContext.js";
import { importWorkbook, listSheets, MAX_UPLOAD_BYTES } from "../importer/index.js";
import { checkLayout } from "../importer/validateLayout.js";

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

const summary = (t) => ({
  id: t.id, name: t.name, fileName: t.fileName, sheetName: t.sheetName, isActive: t.isActive,
  warningCount: (t.warnings || []).length, createdAt: t.createdAt, updatedAt: t.updatedAt,
});

async function schoolName() {
  const ctx = getTenant();
  const school = ctx?.schoolId ? await School.findByPk(ctx.schoolId) : null;
  return school?.name || null;
}

function checkFile(buffer, fileName) {
  if (!buffer || !buffer.length) throw fail("No file was sent.");
  if (buffer.length > MAX_UPLOAD_BYTES) throw fail("The Excel file is larger than 5 MB.", 413);
  if (fileName && !/\.(xlsx|xlsm)$/i.test(fileName)) throw fail("Only .xlsx and .xlsm Excel files are accepted.");
}

const imageRows = (images, templateId) =>
  images.map((im) => ({ kind: "other", name: im.name, mime: im.mime, size: im.buffer.length, data: im.buffer, templateId, ref: im.ref }));

async function full(t) {
  const assets = await SchoolAsset.findAll({ where: { templateId: t.id }, attributes: { exclude: ["data"] } });
  return {
    ...summary(t),
    layout: repairLayout(t.layout), warnings: t.warnings, notes: t.notes, report: t.report,
    images: assets.map((a) => ({ ref: a.ref, assetId: a.id, mime: a.mime })),
  };
}

export async function listTemplates() {
  const rows = await ReportTemplate.findAll({ attributes: { exclude: ["original", "layout"] }, order: [["createdAt", "DESC"]] });
  return rows.map(summary);
}

export async function inspectUpload({ buffer, fileName }) {
  checkFile(buffer, fileName);
  return listSheets(buffer);
}

export async function createTemplate({ buffer, fileName, name, sheetName }) {
  checkFile(buffer, fileName);
  const result = await importWorkbook(buffer, { sheetName, schoolName: await schoolName() });
  const title = (name && String(name).trim().slice(0, 150)) || String(fileName || result.sheetName).replace(/\.(xlsx|xlsm)$/i, "");
  const id = await sequelize.transaction(async (transaction) => {
    const t = await ReportTemplate.create(
      { name: title, fileName: fileName ? String(fileName).slice(0, 255) : null, sheetName: result.sheetName, layout: result.layout, warnings: result.warnings, notes: result.notes, report: result.report, original: buffer },
      { transaction }
    );
    if (result.images.length) await SchoolAsset.bulkCreate(imageRows(result.images, t.id), { transaction });
    return t.id;
  });
  return full(await ReportTemplate.findByPk(id));
}

export async function getTemplate(id) {
  const t = await ReportTemplate.findByPk(id, { attributes: { exclude: ["original"] } });
  if (!t) throw fail("Template not found.", 404);
  return full(t);
}

export async function getActiveTemplate() {
  const t = await ReportTemplate.findOne({ where: { isActive: true }, attributes: { exclude: ["original"] } });
  return t ? full(t) : null;
}

export async function templateSheets(id) {
  const t = await ReportTemplate.findByPk(id);
  if (!t?.original) throw fail("Template not found.", 404);
  return listSheets(Buffer.from(t.original));
}

export async function reimportTemplate(id, { sheetName }) {
  const t = await ReportTemplate.findByPk(id);
  if (!t || !t.original) throw fail("Template not found.", 404);
  const result = await importWorkbook(Buffer.from(t.original), { sheetName, schoolName: await schoolName() });
  await sequelize.transaction(async (transaction) => {
    await SchoolAsset.destroy({ where: { templateId: t.id }, transaction });
    await t.update({ sheetName: result.sheetName, layout: result.layout, warnings: result.warnings, notes: result.notes, report: result.report }, { transaction });
    if (result.images.length) await SchoolAsset.bulkCreate(imageRows(result.images, t.id), { transaction });
  });
  return full(await ReportTemplate.findByPk(id));
}

export async function renameTemplate(id, name) {
  const title = String(name || "").trim().slice(0, 150);
  if (!title) throw fail("A name is required.");
  const t = await ReportTemplate.findByPk(id, { attributes: { exclude: ["original"] } });
  if (!t) throw fail("Template not found.", 404);
  await t.update({ name: title });
  return summary(t);
}

// Saves a layout edited in the card designer. The imported one can always be restored with reimport.
export async function saveLayout(id, layout) {
  const problems = checkLayout(layout);
  if (problems.length) throw fail(`The design could not be saved: ${problems.join(" ")}`);
  const t = await ReportTemplate.findByPk(id, { attributes: { exclude: ["original"] } });
  if (!t) throw fail("Template not found.", 404);
  await t.update({ layout, report: { ...(t.report || {}), edited: true, editedAt: new Date().toISOString() } });
  return full(t);
}

export async function activateTemplate(id) {
  await sequelize.transaction(async (transaction) => {
    const t = await ReportTemplate.findByPk(id, { attributes: { exclude: ["original"] }, transaction });
    if (!t) throw fail("Template not found.", 404);
    await ReportTemplate.update({ isActive: false }, { where: { isActive: true }, transaction });
    await t.update({ isActive: true }, { transaction });
  });
  return getTemplate(id);
}

export async function deactivateTemplates() {
  await ReportTemplate.update({ isActive: false }, { where: { isActive: true } });
}

export async function deleteTemplate(id) {
  await sequelize.transaction(async (transaction) => {
    const t = await ReportTemplate.findByPk(id, { attributes: { exclude: ["original"] }, transaction });
    if (!t) throw fail("Template not found.", 404);
    await SchoolAsset.destroy({ where: { templateId: t.id }, transaction });
    await t.destroy({ transaction });
  });
}
