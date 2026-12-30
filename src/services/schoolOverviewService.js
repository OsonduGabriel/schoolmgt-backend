// The whole school for one term (admin).
import { SchoolClass } from "../models/index.js";
import { getClassSummary, loadScheme } from "./markService.js";
import { teachersOfClass } from "./reportDataService.js";
import { buildOverview } from "../utils/schoolOverview.js";

export async function getSchoolOverview({ term, session }) {
  const { scheme } = await loadScheme(term); // 409 without a scheme, even with no classes
  const classes = await SchoolClass.findAll({ order: [["name", "ASC"], ["arm", "ASC"]] });
  const loaded = [];
  // one class at a time, so a large school does not use up the database connections
  for (const c of classes) {
    const summary = await getClassSummary({ classId: c.id, term, session });
    if (summary.classSize) loaded.push({ summary, teachers: await teachersOfClass(c.id) });
  }
  return {
    term,
    session,
    passMark: scheme.passMark,
    subjectPassMark: scheme.subjectPassMark,
    subjectMax: scheme.overallMax,
    ...buildOverview(loaded),
  };
}
