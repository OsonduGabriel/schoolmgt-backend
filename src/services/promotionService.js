import { getAnnual } from "./annualService.js";
// End of year: move a class up, keep repeaters behind, and remember where everyone was.
import { Op } from "sequelize";
import sequelize from "../config/database.js";
import { Student, SchoolClass, ClassHistory, Mark } from "../models/index.js";
import { classMasterName } from "./reportDataService.js";

function httpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

const label = (c) => [c.name, c.arm].filter(Boolean).join(" ");

async function findClass(id) {
  const schoolClass = await SchoolClass.findByPk(id);
  if (!schoolClass) throw httpError("Class not found.", 404);
  return schoolClass;
}

// Students of the class not yet dealt with for this year, and how many already were
export async function previewPromotion({ classId, session }) {
  await findClass(classId);
  const done = (await ClassHistory.findAll({ where: { session }, attributes: ["studentId", "classId"] }));
  const students = await Student.findAll({
    where: { classId },
    attributes: ["id", "firstName", "lastName", "admissionNumber", "repeater"],
    order: [["lastName", "ASC"], ["firstName", "ASC"]],
  });
  const handled = new Set(done.map((r) => r.studentId));
  const annual = await getAnnual({ classId, session });
  return {
    graded: Boolean(annual),
    students: students.filter((s) => !handled.has(s.id)).map((s) => {
      const a = annual?.students.get(s.id);
      return {
        ...s.get({ plain: true }),
        annualAverage: a?.average ?? null,
        granted: a?.granted ?? false,
        // null: no annual average, the admin must choose
        suggested: a?.granted || a?.passed ? "move" : a?.passed === false ? "repeat" : null,
      };
    }),
    recorded: done.filter((r) => r.classId === classId).length,
  };
}

// students: [{ studentId, action: "move" | "repeat" }]. A student left out is not touched.
export async function promote({ classId, session, toClassId, students: wanted }) {
  const from = await findClass(classId);
  const actions = new Map(wanted.map((s) => [s.studentId, s.action]));
  const moving = [...actions.values()].includes("move");
  if (moving) {
    if (!toClassId) throw httpError("Choose the class the students move to.", 400);
    if (toClassId === classId) throw httpError("Choose a different class to move to.", 400);
    await findClass(toClassId);
  }
  const masterName = await classMasterName(from.classMasterId);

  try {
    return await sequelize.transaction(async (transaction) => {
      const students = await Student.findAll({ where: { classId, id: { [Op.in]: [...actions.keys()] } }, transaction, lock: true });
      if (students.length !== actions.size) throw httpError("One or more students are no longer in this class. Reload and try again.", 409);

      let moved = 0;
      for (const student of students) {
        const repeats = actions.get(student.id) === "repeat";
        await ClassHistory.create(
          { studentId: student.id, session, classId, movedToClassId: repeats ? classId : toClassId, repeater: student.repeater, classMasterName: masterName },
          { transaction }
        );
        await Mark.update({ classId }, { where: { studentId: student.id, classId: null }, transaction });
        await student.update({ classId: repeats ? classId : toClassId, repeater: repeats }, { transaction });
        if (!repeats) moved++;
      }
      return { moved, repeating: students.length - moved };
    });
  } catch (error) {
    if (error.name === "SequelizeUniqueConstraintError") {
      throw httpError("Some of these students were already promoted for this year. Reload and try again.", 409);
    }
    throw error;
  }
}

// Put a class back as it was before its promotion. Students moved again since then are left alone.
export async function undoPromotion({ classId, session }) {
  const schoolClass = await findClass(classId);
  return sequelize.transaction(async (transaction) => {
    const rows = await ClassHistory.findAll({ where: { classId, session }, transaction });
    if (!rows.length) throw httpError(`There is no promotion of ${label(schoolClass)} for ${session}.`, 404);
    let restored = 0;
    for (const row of rows) {
      const student = await Student.findByPk(row.studentId, { transaction });
      const later = await ClassHistory.count({ where: { studentId: row.studentId, session: { [Op.gt]: session } }, transaction });
      if (!student || later || student.classId !== row.movedToClassId) continue;
      await student.update({ classId: row.classId, repeater: row.repeater }, { transaction });
      await row.destroy({ transaction });
      restored++;
    }
    return { restored, leftAlone: rows.length - restored };
  });
}
