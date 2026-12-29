// Subject analysis for an admin (any class) or the class master (their own class).
import { Op } from "sequelize";
import { Student } from "../models/index.js";
import { getClassSummary } from "./markService.js";
import { getScheme } from "./gradingService.js";
import { loadClass } from "./conductService.js";
import { teachersOfClass } from "./reportDataService.js";
import { analyseSubjects } from "../utils/subjectAnalysis.js";
import { TERMS } from "./annualService.js";

export async function getSubjectAnalysis({ classId, term, session }, actor) {
  await loadClass(actor, classId); // 404 / 403 before anything is calculated

  const current = await getClassSummary({ classId, term, session }); // 409 without a scheme
  const summaries = [];
  for (const name of TERMS) {
    if (name === term) {
      summaries.push({ term: name, summary: current });
      continue;
    }
    try {
      summaries.push({ term: name, summary: await getClassSummary({ classId, term: name, session }) });
    } catch (error) {
      if (error.statusCode !== 409) throw error; // no assessment defined for that term
      summaries.push({ term: name, summary: null });
    }
  }

  const ids = current.rows.map((r) => r.student.id);
  const students = ids.length
    ? await Student.findAll({ where: { id: { [Op.in]: ids } }, attributes: ["id", "gender"] })
    : [];
  const scheme = await getScheme();

  return {
    class: current.class,
    term,
    session,
    configured: current.configured,
    classSize: current.classSize,
    subjectMax: current.subjectMax,
    passMark: scheme.subjectPassMark,
    subjects: analyseSubjects({
      summaries,
      term,
      scheme,
      genders: new Map(students.map((s) => [s.id, s.gender])),
      teachers: await teachersOfClass(classId),
    }),
  };
}
