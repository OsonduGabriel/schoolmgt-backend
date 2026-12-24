// The annual result: the average of the three term averages. Shown on the third term card,
// which is the annual card, and used to suggest who moves up.
import { getClassSummary } from "./markService.js";
import { getScheme } from "./gradingService.js";
import { StudentConduct } from "../models/index.js";
import { annualResults } from "../utils/annual.js";

export const TERMS = ["First Term", "Second Term", "Third Term"];

export async function getAnnual({ classId, session }) {
  const scheme = await getScheme();
  if (!scheme) return null;
  const summaries = [];
  for (const term of TERMS) {
    try {
      summaries.push(await getClassSummary({ classId, term, session }));
    } catch (error) {
      if (error.statusCode !== 409) throw error; // no assessment defined for this term
      summaries.push({ rows: [] });
    }
  }
  const ids = [...new Set(summaries.flatMap((s) => s.rows.map((r) => r.studentId)))];
  const granted = ids.length
    ? await StudentConduct.findAll({ where: { session, term: "Third Term", promotionGranted: true, studentId: ids } })
    : [];
  return annualResults({ summaries, scheme, granted: new Set(granted.map((g) => g.studentId)) });
}
