// Pure assembly of one student's report-card data from a class summary (see markService.getClassSummary).
// No database, no Express: everything is already calculated by gradingEngine; this only arranges
// it into the field catalogue a report-card layout uses (school, term, student, subjects by group,
// summary, class profile, remarks, discipline, legend).

export function ordinal(n) {
  if (n === null || n === undefined) return null;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"}`;
}

// Roll number: the student's serial number at registration, which is the last two digits
// of the registration (admission) number: FHS/26/007 -> "07". Blank if it has no digits.
export function rollNumber(admissionNumber) {
  const digits = /(\d+)\D*$/.exec(String(admissionNumber ?? ""))?.[1];
  return digits ? digits.slice(-2).padStart(2, "0") : null;
}

export const NO_CONDUCT = { punishment: null, absences: null, lateness: null, suspension: null, dismissal: null };

// only the five printed figures, null where nothing was entered
export const disciplineOf = (conduct) =>
  Object.fromEntries(Object.keys(NO_CONDUCT).map((key) => [key, conduct?.[key] ?? null]));

function annualFields(a) {
  const term = (i) => a?.terms[i] || {};
  return {
    term1Average: term(0).average ?? null, term1Position: ordinal(term(0).position ?? null),
    term2Average: term(1).average ?? null, term2Position: ordinal(term(1).position ?? null),
    term3Average: term(2).average ?? null, term3Position: ordinal(term(2).position ?? null),
    average: a?.average ?? null,
    position: ordinal(a?.position ?? null),
    appreciation: a?.appreciation ?? null,
    passed: a?.passed ?? null,
    decision: a?.decision ?? null,
  };
}

const fullName = (s) => [s.firstName, s.lastName].filter(Boolean).join(" ");

export function buildStudentReportData({
  school = null,
  student,            // { id, firstName, lastName, gender, dateOfBirth, admissionNumber }
  className = null,
  term,
  session,
  scheme,             // the school's scheme (with assessments and bands)
  summary,            // result of getClassSummary
  row,                // the student's row of summary.rows
  teachersBySubject = new Map(),
  remarks = null,     // { teacherRemark, principalRemark }
  termDetail = null,  // { issuedAt, issuedOn, resumesOn } the admin entered for this term (optional)
  issuedOn = new Date().toISOString().slice(0, 10),
  conduct = null,     // discipline and attendance entered for this student and term
  classMaster = null, // name of the class master
  annual = null,      // result of getAnnual, for the third term only
}) {
  const subjects = summary.subjects.map((s) => {
    const r = row.subjectResults[s.subjectId];
    const teachers = teachersBySubject.get(s.subjectId) || [];
    return {
      subjectId: s.subjectId,
      name: s.name,
      code: s.code,
      group: s.groupName,
      coefficient: s.coefficient,
      order: s.order,
      teachers,
      teacher: teachers.join(", "),
      scores: r.scores,
      hasMarks: r.hasMarks,
      average: r.average,
      total: r.total,
      maxTotal: r.maxTotal,
      percent: r.percent,
      remark: r.remark,
      passed: r.passed,
      rank: r.rank,
      rankedStudents: s.rankedStudents,
    };
  });

  const groups = summary.groups.map((name) => {
    const totals = row.groups.find((g) => g.name === name) || {};
    const members = subjects.filter((s) => s.group === name);
    return {
      name,
      listedCoef: members.reduce((sum, s) => sum + s.coefficient, 0),
      totalCoef: totals.totalCoef ?? 0,
      totalMarks: totals.totalMarks ?? 0,
      average: totals.average ?? null,
      subjects: members,
    };
  });

  const weak = new Set(row.weakSubjectIds || []);

  return {
    school: school ? { ...school, motto: school.motto ?? null } : null,
    term: {
      name: term,
      session,
      resumesOn: termDetail?.resumesOn || null,
      issuedOn: termDetail?.issuedOn || issuedOn,
      issuedAt: termDetail?.issuedAt || null,
    },
    student: {
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      fullName: fullName(student),
      gender: student.gender,
      dateOfBirth: student.dateOfBirth,
      admissionNumber: student.admissionNumber,
      className,
      rollNo: rollNumber(student.admissionNumber),
      repeater: student.repeater ?? null,
      classMaster,
    },
    scheme: {
      name: scheme.name,
      combineMethod: scheme.combineMethod,
      overallMax: scheme.overallMax,
      passMark: scheme.passMark,
      subjectPassMark: scheme.subjectPassMark,
      honourRollMin: scheme.honourRollMin,
      assessments: summary.assessments,
      subjectBands: scheme.subjectBands,
      subjectBandRules: scheme.subjectBandRules || [],
      overallBands: scheme.overallBands,
    },
    assessments: summary.assessments,
    subjects,
    groups,
    summary: {
      hasResults: row.hasResults,
      classSize: summary.classSize,
      configured: summary.configured,
      subjectMax: summary.subjectMax,
      maxTotal: summary.maxTotal,           // over every subject of the class
      classTotalCoef: summary.totalCoef,    // coefficients of every subject of the class
      totalCoef: row.totalCoef,             // coefficients of the subjects this student has marks in
      grandTotal: row.grandTotal,
      average: row.average,
      percent: row.percent,
      position: row.position,
      positionOrdinal: ordinal(row.position),
      subjectCount: row.subjectCount,
      passedSubjects: row.passedSubjects,
      passed: row.passed,
      appreciation: row.appreciation,
      honourRoll: row.honourRoll,
      workHardIn: subjects.filter((s) => weak.has(s.subjectId)).map((s) => s.name),
    },
    // the third term card is the annual card: its class profile is the annual one
    profile: annual ? annual.profile : summary.profile,
    annual: annual ? annualFields(annual.students.get(student.id)) : null,
    remarks: {
      teacher: remarks?.teacherRemark ?? null,
      principal: remarks?.principalRemark ?? null,
    },
    discipline: disciplineOf(conduct),
  };
}
