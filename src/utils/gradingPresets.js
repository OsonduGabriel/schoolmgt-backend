// Ready-made grading schemes a school admin can start from (then edit).

export const PRESETS = {
  // The school's own Excel card "Report Card F1 1st Term": two sequences per term, each out of 20,
  // averaged, then multiplied by the subject coefficient. Appreciation bands and the 13/20 honour
  // roll come from that sheet. Subject remarks follow the sheet's formulas (checked on all three
  // term cards): a coefficient 5 subject needs 80/70/60/50 percent for CVWA/CWA/CA/CAA, but
  // coefficient 3 and 2 subjects need 90/70/60/50 (54, 42, 36, 30 out of 60; 36, 28, 24, 20 out
  // of 40). The legend printed on the card says 80% for everyone: to follow the legend instead,
  // empty subjectBandRules. Coefficients 4 and 1 do not occur on the sheet; 4 and above use 80%.
  frankvic: {
    name: "Sequences /20 with coefficients (Frankvic)",
    combineMethod: "average",
    overallMax: 20,
    passMark: 10,
    subjectPassMark: 10,
    honourRollMin: 13,
    subjectBands: [
      { minPercent: 80, label: "CVWA" },
      { minPercent: 70, label: "CWA" },
      { minPercent: 60, label: "CA" },
      { minPercent: 50, label: "CAA" },
      { minPercent: 0, label: "CNA" },
    ],
    subjectBandRules: [
      {
        maxCoefficient: 3,
        bands: [
          { minPercent: 90, label: "CVWA" },
          { minPercent: 70, label: "CWA" },
          { minPercent: 60, label: "CA" },
          { minPercent: 50, label: "CAA" },
          { minPercent: 0, label: "CNA" },
        ],
      },
    ],
    overallBands: [
      { minPercent: 90, label: "EXCELLENT" },
      { minPercent: 80, label: "VERY GOOD" },
      { minPercent: 70, label: "GOOD" },
      { minPercent: 60, label: "AVERAGE" },
      { minPercent: 50, label: "FAIR" },
      { minPercent: 30, label: "POOR" },
      { minPercent: 0, label: "VERY POOR" },
    ],
    assessments: [
      { key: "SEQ1", label: "SEQ1", maxScore: 20, term: "First Term", order: 1 },
      { key: "SEQ2", label: "SEQ2", maxScore: 20, term: "First Term", order: 2 },
      { key: "SEQ3", label: "SEQ3", maxScore: 20, term: "Second Term", order: 3 },
      { key: "SEQ4", label: "SEQ4", maxScore: 20, term: "Second Term", order: 4 },
      { key: "SEQ5", label: "SEQ5", maxScore: 20, term: "Third Term", order: 5 },
      { key: "SEQ6", label: "SEQ6", maxScore: 20, term: "Third Term", order: 6 },
    ],
  },

  // What the app has always done: CA out of 40 + exam out of 60 = 100, grades A to F.
  ca_exam: {
    name: "CA /40 + Exam /60",
    combineMethod: "sum",
    overallMax: 100,
    passMark: 40,
    subjectPassMark: 40,
    honourRollMin: null,
    subjectBands: [
      { minPercent: 70, label: "A" },
      { minPercent: 60, label: "B" },
      { minPercent: 50, label: "C" },
      { minPercent: 40, label: "D" },
      { minPercent: 30, label: "E" },
      { minPercent: 0, label: "F" },
    ],
    subjectBandRules: [],
    overallBands: [
      { minPercent: 70, label: "Excellent" },
      { minPercent: 60, label: "Very Good" },
      { minPercent: 50, label: "Good" },
      { minPercent: 40, label: "Pass" },
      { minPercent: 30, label: "Poor" },
      { minPercent: 0, label: "Fail" },
    ],
    assessments: [
      { key: "CA", label: "CA", maxScore: 40, term: null, order: 1 },
      { key: "EXAM", label: "Exam", maxScore: 60, term: null, order: 2 },
    ],
  },
};
