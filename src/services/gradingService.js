import { Op } from "sequelize";
import sequelize from "../config/database.js";
import { GradingScheme, Assessment, ClassSubject, Subject, SchoolClass, Mark } from "../models/index.js";
import { PRESETS } from "../utils/gradingPresets.js";

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

const plainScheme = (scheme) => {
  const data = scheme.toJSON();
  data.assessments = (data.assessments || []).sort((a, b) => (a.order - b.order) || a.key.localeCompare(b.key));
  return data;
};

// The school's scheme with its assessments, or null when none has been set up yet
export async function getScheme() {
  const scheme = await GradingScheme.findOne({ include: [{ model: Assessment, as: "assessments" }] });
  return scheme ? plainScheme(scheme) : null;
}

export function listPresets() {
  return Object.entries(PRESETS).map(([id, preset]) => ({ id, ...preset }));
}

// Rules the validator cannot express
function checkScheme(data) {
  const TERMS = ["First Term", "Second Term", "Third Term"];
  const termTotals = TERMS.map((t) =>
    data.assessments.filter((a) => !a.term || a.term === t).reduce((sum, a) => sum + a.maxScore, 0)
  );
  if (data.combineMethod === "sum" && new Set(termTotals).size > 1) {
    throw httpError("With the sum method every term must add up to the same maximum.", 400);
  }
  if (termTotals.some((t) => t === 0)) {
    throw httpError("Every term needs at least one assessment.", 400);
  }
  const subjectMax = data.combineMethod === "sum" ? termTotals[0] : data.overallMax;

  for (const [field, bands] of [["subjectBands", data.subjectBands], ["overallBands", data.overallBands]]) {
    if (!bands.some((b) => b.minPercent === 0)) {
      throw httpError(`${field}: one band must start at 0 so every mark gets a label.`, 400);
    }
    if (new Set(bands.map((b) => b.minPercent)).size !== bands.length) {
      throw httpError(`${field}: two bands start at the same percentage.`, 400);
    }
  }

  data.subjectBandRules.forEach((rule, i) => {
    const where = `subjectBandRules[${i}]`;
    if (rule.minCoefficient == null && rule.maxCoefficient == null) {
      throw httpError(`${where}: set a minimum or a maximum coefficient (or both).`, 400);
    }
    if (rule.minCoefficient != null && rule.maxCoefficient != null && rule.minCoefficient > rule.maxCoefficient) {
      throw httpError(`${where}: the minimum coefficient is above the maximum.`, 400);
    }
    if (!rule.bands.some((b) => b.minPercent === 0)) {
      throw httpError(`${where}: one band must start at 0 so every mark gets a label.`, 400);
    }
    if (new Set(rule.bands.map((b) => b.minPercent)).size !== rule.bands.length) {
      throw httpError(`${where}: two bands start at the same percentage.`, 400);
    }
  });

  const keys = data.assessments.map((a) => a.key);
  if (new Set(keys).size !== keys.length) throw httpError("Assessment keys must be different from each other.", 400);

  if (data.passMark > subjectMax || data.subjectPassMark > subjectMax) {
    throw httpError(`The pass marks cannot be above the subject maximum (${subjectMax}).`, 400);
  }
  if (data.honourRollMin != null && data.honourRollMin > subjectMax) {
    throw httpError(`The honour roll average cannot be above the subject maximum (${subjectMax}).`, 400);
  }
}

// Create or replace the school's scheme and reconcile its assessments by key.
// An assessment that already has marks cannot be removed, and its maximum cannot go below a saved mark.
export async function saveScheme(data) {
  const clean = {
    ...data,
    honourRollMin: data.honourRollMin ?? null,
    subjectBandRules: (data.subjectBandRules || []).map((rule) => ({
      minCoefficient: rule.minCoefficient == null ? null : Number(rule.minCoefficient),
      maxCoefficient: rule.maxCoefficient == null ? null : Number(rule.maxCoefficient),
      bands: rule.bands.map((b) => ({ minPercent: Number(b.minPercent), label: String(b.label).trim() })),
    })),
    assessments: data.assessments.map((a, i) => ({
      key: String(a.key).trim().toUpperCase(),
      label: String(a.label).trim(),
      maxScore: Number(a.maxScore),
      term: a.term || null,
      order: a.order ?? i + 1,
    })),
  };
  checkScheme(clean);

  await sequelize.transaction(async (transaction) => {
    let scheme = await GradingScheme.findOne({ transaction });
    const fields = {
      name: clean.name,
      combineMethod: clean.combineMethod,
      overallMax: clean.overallMax,
      passMark: clean.passMark,
      subjectPassMark: clean.subjectPassMark,
      honourRollMin: clean.honourRollMin,
      subjectBands: clean.subjectBands.map((b) => ({ minPercent: Number(b.minPercent), label: String(b.label).trim() })),
      subjectBandRules: clean.subjectBandRules,
      overallBands: clean.overallBands.map((b) => ({ minPercent: Number(b.minPercent), label: String(b.label).trim() })),
    };

    if (scheme) await scheme.update(fields, { transaction });
    else scheme = await GradingScheme.create(fields, { transaction });

    const existing = await Assessment.findAll({ where: { schemeId: scheme.id }, transaction });
    const byKey = new Map(existing.map((a) => [a.key, a]));
    const wanted = new Set(clean.assessments.map((a) => a.key));

    for (const old of existing) {
      if (wanted.has(old.key)) continue;
      const used = await Mark.count({ where: { assessmentId: old.id }, transaction });
      if (used > 0) throw httpError(`${old.key} already has ${used} saved mark(s), so it cannot be removed.`, 409);
      await old.destroy({ transaction });
    }

    for (const a of clean.assessments) {
      const current = byKey.get(a.key);
      if (!current) {
        await Assessment.create({ ...a, schemeId: scheme.id }, { transaction });
        continue;
      }
      if (a.maxScore < current.maxScore) {
        const over = await Mark.count({ where: { assessmentId: current.id, score: { [Op.gt]: a.maxScore } }, transaction });
        if (over > 0) throw httpError(`${a.key}: ${over} saved mark(s) are above the new maximum of ${a.maxScore}.`, 409);
      }
      if (a.term !== current.term) {
        const used = await Mark.count({ where: { assessmentId: current.id }, transaction });
        if (used > 0) throw httpError(`${a.key} already has saved marks, so its term cannot be changed.`, 409);
      }
      await current.update({ label: a.label, maxScore: a.maxScore, term: a.term, order: a.order }, { transaction });
    }
  });

  return getScheme();
}

export async function applyPreset(presetId) {
  const preset = PRESETS[presetId];
  if (!preset) throw httpError("Unknown preset.", 400);
  return saveScheme(structuredClone(preset));
}

// ---- Subjects of one class (coefficient, group, order) ---------------------

async function findClass(classId) {
  const schoolClass = await SchoolClass.findByPk(classId);
  if (!schoolClass) throw httpError("Class not found.", 404);
  return schoolClass;
}

// Every subject of the school with this class's settings (`included` false when the class does not use it)
export async function listClassSubjects(classId) {
  const schoolClass = await findClass(classId);
  const [subjects, rows] = await Promise.all([
    Subject.findAll({ attributes: ["id", "name", "code"], order: [["name", "ASC"]] }),
    ClassSubject.findAll({ where: { classId } }),
  ]);
  const byId = new Map(rows.map((r) => [r.subjectId, r]));

  const data = subjects.map((s) => {
    const row = byId.get(s.id);
    return {
      subjectId: s.id,
      name: s.name,
      code: s.code,
      included: !!row,
      coefficient: row ? row.coefficient : 1,
      groupName: row ? row.groupName : null,
      order: row ? row.order : 0,
    };
  });
  data.sort((a, b) => (b.included - a.included) || (a.order - b.order) || a.name.localeCompare(b.name));

  return { class: { id: schoolClass.id, name: schoolClass.name, arm: schoolClass.arm }, subjects: data };
}

// Replace the subject list of a class
export async function saveClassSubjects(classId, items) {
  await findClass(classId);

  const ids = items.map((i) => i.subjectId);
  if (new Set(ids).size !== ids.length) throw httpError("A subject is listed twice.", 400);
  if (ids.length) {
    const found = await Subject.count({ where: { id: { [Op.in]: ids } } });
    if (found !== ids.length) throw httpError("One or more subjects were not found.", 404);
  }

  await sequelize.transaction(async (transaction) => {
    await ClassSubject.destroy({ where: { classId }, transaction });
    await ClassSubject.bulkCreate(
      items.map((i, index) => ({
        classId,
        subjectId: i.subjectId,
        coefficient: Number(i.coefficient ?? 1),
        groupName: i.groupName ? String(i.groupName).trim().toUpperCase() : null,
        order: i.order ?? index + 1,
      })),
      { transaction }
    );
  });

  return listClassSubjects(classId);
}

// Give a class the same subjects, coefficients and groups as another class
export async function copyClassSubjects(classId, fromClassId) {
  await findClass(classId);
  await findClass(fromClassId);
  if (classId === fromClassId) throw httpError("Choose a different class to copy from.", 400);

  const rows = await ClassSubject.findAll({ where: { classId: fromClassId } });
  if (!rows.length) throw httpError("That class has no subjects set up yet.", 400);

  return saveClassSubjects(
    classId,
    rows.map((r) => ({ subjectId: r.subjectId, coefficient: r.coefficient, groupName: r.groupName, order: r.order }))
  );
}
