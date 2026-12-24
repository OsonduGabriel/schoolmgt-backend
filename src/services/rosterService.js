// Who was in a class in a given school year. After a promotion that comes from class_history;
// for a year that has not been closed it is the class's current students.
import { Op } from "sequelize";
import { ClassHistory } from "../models/index.js";

// A Student "where" for the roster of a class in a session
export async function rosterWhere(classId, session) {
  const recorded = await ClassHistory.findAll({ where: { session }, attributes: ["studentId", "classId"] });
  const here = recorded.filter((r) => r.classId === classId).map((r) => r.studentId);
  if (here.length) return { id: { [Op.in]: here } };
  // students who have already been moved in from another class do not belong to that year
  const elsewhere = recorded.map((r) => r.studentId);
  return elsewhere.length ? { classId, id: { [Op.notIn]: elsewhere } } : { classId };
}

// The same, limited to the ids a client sent
export async function inRoster(classId, session, ids) {
  return { [Op.and]: [await rosterWhere(classId, session), { id: { [Op.in]: ids } }] };
}

export const historyOf = (studentId, session) => ClassHistory.findOne({ where: { studentId, session } });
