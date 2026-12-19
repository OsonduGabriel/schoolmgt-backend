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
      rollNo: null,
      repeater: null,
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
    profile: summary.profile,
    remarks: {
      teacher: remarks?.teacherRemark ?? null,
      principal: remarks?.principalRemark ?? null,
    },
    // No data model yet: the layout prints these blank
    discipline: { punishment: null, absences: null, lateness: null, suspension: null, dismissal: null },
  };
}
