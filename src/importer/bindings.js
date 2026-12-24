// What the importer recognises. Everything here maps text found in an Excel card to a field of the
// report-card catalogue (see the field list in the frontend's layoutEngine.js). Nothing is calculated.

export const normalise = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[:.]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();

// ---------- labels: "FULL NAMES:", "Class Size" ... the value sits next to (or under) the label ----------
// field = template for the value cell. `none` = a known label that the system has no data for (stays blank).
export const LABELS = [
  { re: /^(full ?names?|names?|student'?s? names?|name of student|noms?( et prenoms?)?|nom de l'eleve)$/, tpl: "{{student.fullName}}", upper: true },
  { re: /^(date of birth|dob|d\.?o\.?b|born on|born|date de naissance|ne\(e\) le)$/, tpl: "{{student.dateOfBirth|date}}" },
  { re: /^(sex|gender|sexe)$/, tpl: "{{student.sex}}" },
  { re: /^(class|classe|form|grade)$/, tpl: "{{student.className}}" },
  { re: /^(reg(istration)?[ .]*(no|number|num)|reg ?\. ?no|admission( no| number)?|matricule|student id|id no)$/, tpl: "{{student.admissionNumber}}" },
  { re: /^(roll ?(no|number|num))$/, tpl: "{{student.rollNo}}" },
  { re: /^(repeater|redoublant\(e\)?|repeating)$/, tpl: "{{student.repeater|yesno}}" },
  { re: /^(academic year|session|school year|year|annee scolaire)$/, tpl: "{{term.session}}" },
  { re: /^(term|trimestre|semester|period)$/, tpl: "{{term.name}}" },
  { re: /^(class size|enrol+ment|number on roll|no\.? in class|number in class|effectif)$/, tpl: "{{summary.classSize}}" },
  { re: /^(total marks?|marks? obtained|total points)$/, tpl: "{{summary.grandTotal|fixed:2|dash}}", suffix: "summary.maxTotal" },
  { re: /^(total )?coefficients?$/, tpl: "{{summary.totalCoef}}" },
  { re: /^(1st|first) term (average|avg)$/, tpl: "{{annual.term1Average|fixed:2|dash}}" },
  { re: /^(1st|first) term (position|rank)$/, tpl: "{{annual.term1Position|dash}}" },
  { re: /^(2nd|second) term (average|avg)$/, tpl: "{{annual.term2Average|fixed:2|dash}}" },
  { re: /^(2nd|second) term (position|rank)$/, tpl: "{{annual.term2Position|dash}}" },
  { re: /^(3rd|third) term (average|avg)$/, tpl: "{{annual.term3Average|fixed:2|dash}}" },
  { re: /^(3rd|third) term (position|rank)$/, tpl: "{{annual.term3Position|dash}}" },
  { re: /^annual (average|avg)$/, tpl: "{{annual.average|fixed:2|dash}}" },
  { re: /^annual (position|rank)$/, tpl: "{{annual.position|dash}}" },
  { re: /^(average|avg|moyenne|general average|moyenne generale|term average)$/, tpl: "{{summary.average|fixed:2|dash}}", suffix: "scheme.overallMax" },
  { re: /^(position|rank|rang|class position|position in class)$/, tpl: "{{summary.positionOrdinal|dash}}" },
  { re: /^(honou?r roll|tableau d'honneur)$/, tpl: "{{summary.honourRoll|yesno}}" },
  { re: /^(work hard in|weak subjects|subjects to improve|must improve in)$/, tpl: "{{summary.workHardIn|join}}", below: true },
  { re: /^passed in$/, tpl: "{{summary.passedSubjects}}/{{summary.subjectCount}}" },
  { re: /^(% ?passed|percent(age)? passed|pass rate|% de reussite)$/, tpl: "{{profile.percentPassed|fixed:2|dash}}" },
  { re: /^(class average|class avg|moyenne de la classe)$/, tpl: "{{profile.average|fixed:2|dash}}" },
  { re: /^(highest (average|avg|mark)|best average|moyenne la plus forte)$/, tpl: "{{profile.highest|fixed:2|dash}}" },
  { re: /^(lowest (average|avg|mark)|moyenne la plus faible)$/, tpl: "{{profile.lowest|fixed:2|dash}}" },
  { re: /^(school resumes on|school re-?opens( on)?|next term begins( on)?|resumption( date)?|reopening|rentree)$/, tpl: "{{term.resumesOn|date}}", below: true },
  { re: /^punishments?$/, tpl: "{{discipline.punishment}}" },
  { re: /^(total )?absences?$/, tpl: "{{discipline.absences}}" },
  { re: /^(lateness|lates?|tardiness|retards?)( ?\(.*\))?$/, tpl: "{{discipline.lateness}}" },
  { re: /^suspension( in days| \(days\))?$/, tpl: "{{discipline.suspension}}" },
  { re: /^(dismissal|exclusion)$/, tpl: "{{discipline.dismissal}}" },
  { re: /^(class )?teacher'?s? (remarks?|comments?)$/, tpl: "{{remarks.teacher}}", below: true },
  { re: /^(principal|head ?teacher|head master|headmistress)'?s? (remarks?|comments?)$/, tpl: "{{remarks.principal}}", below: true },
  { re: /^(class master(\/mistress)?|class mistress|class teacher|form master|form teacher|titulaire)$/, tpl: "{{student.classMaster}}" },
  { re: /^(school )?stamp$/, none: "stamp" },
];

export function matchLabel(text) {
  const n = normalise(text);
  if (!n || n.length > 40) return null;
  return LABELS.find((l) => l.re.test(n)) || null;
}

// ---------- subject-table column headers ----------
export const COLUMN_HEADERS = [
  { re: /^(subjects?|matieres?|course|courses|subject name)$/, kind: "subject" },
  { re: /^(teacher'?s? ?(name)?|teachers?|enseignants?|tutor)$/, kind: "teacher" },
  { re: /^(seq|sequence|seq\.|test|exam|ca|assessment|eval|evaluation|ass|mark|score)s? ?\.?[0-9a-z]{0,2}$/, kind: "assessment" },
  { re: /^(av|avg|average|moy|moyenne|mean|average mark)$/, kind: "average" },
  { re: /^(coef|coeff|coefficient|coef\.)$/, kind: "coefficient" },
  { re: /^(total|points|marks?|total marks?|note)$/, kind: "total" },
  { re: /^(subject (rank|position)|rank|position|rang|pos)$/, kind: "rank" },
  { re: /^(remarks?|remark|comment|comments|appreciation|observation|grade)$/, kind: "remark" },
];

export function matchColumn(text) {
  const n = normalise(text).replace(/\s+/g, " ");
  if (!n || n.length > 30) return null;
  const hit = COLUMN_HEADERS.find((c) => c.re.test(n));
  return hit ? hit.kind : null;
}

// ---------- formulas that stand alone (no label) ----------
export const FORMULA_HINTS = [
  { re: /"PASSED"[\s\S]*"FAILED"|"FAILED"[\s\S]*"PASSED"/i, tpl: "{{summary.passed|passfail}}", tone: "summary.passed", name: "verdict" },
  { re: /"EXCELLENT"|"VERY GOOD"|"VERY POOR"/i, tpl: "{{summary.appreciation}}", name: "appreciation" },
  { re: /COUNTIF\([^)]*\)\s*&\s*"\/"/i, tpl: "{{summary.passedSubjects}}/{{summary.subjectCount}}", name: "passed subjects" },
  { re: /"YES"\s*,\s*"NO"/i, tpl: "{{summary.honourRoll|yesno}}", name: "honour roll" },
  { re: /(IF\([A-Z]+\$?\d+<\d+,[^&]*&", ","-"\)\s*&?\s*){3,}/i, tpl: "{{summary.workHardIn|join}}", name: "work hard in" },
];

export function matchFormula(formula) {
  const f = String(formula || "");
  return FORMULA_HINTS.find((h) => h.re.test(f)) || null;
}

// ---------- static texts that are really per-card values ----------
const ORDINAL_TERM = /\b(first|second|third|1st|2nd|3rd)\s+term\b/gi;
const YEAR_RANGE = /\b(20\d\d)\s*[\/\-\u2013]\s*(20\d\d)\b/g;
const DONE_IN = /^\s*(done|issued)\s+(in|at)\b/i;

const isUpper = (s) => s === s.toUpperCase() && /[A-Z]/.test(s);

// Returns { text, parts?, changed } for a static text. `schoolName` (optional) lets the school's own name be bound.
export function rewriteStaticText(text, { schoolName } = {}) {
  const raw = String(text ?? "");
  if (!raw.trim()) return { text: raw, changed: false };

  if (DONE_IN.test(raw)) {
    return {
      text: "",
      parts: [
        { text: "Done in {{term.issuedAt}}, on {{term.issuedOn|date}}", showIf: "term.issuedAt" },
        { text: "Issued on {{term.issuedOn|date}}", showIf: "!term.issuedAt" },
      ],
      changed: true,
    };
  }

  if (schoolName) {
    const a = normalise(raw).replace(/[^a-z0-9 ]/g, "");
    const b = normalise(schoolName).replace(/[^a-z0-9 ]/g, "");
    if (a && a === b) return { text: isUpper(raw.trim()) ? "{{school.name|upper}}" : "{{school.name}}", changed: true };
  }

  let out = raw;
  let changed = false;
  out = out.replace(ORDINAL_TERM, (m) => {
    changed = true;
    return isUpper(m) ? "{{term.name|upper}}" : "{{term.name}}";
  });
  out = out.replace(YEAR_RANGE, () => {
    changed = true;
    return "{{term.session}}";
  });
  return { text: out, changed };
}

// Escapes "{{" in typed text so that a cell which happens to contain braces is never read as a field.
export const escapeStatic = (s) => String(s ?? "").replace(/\{\{/g, "{ {");

// ---------- numbers ----------
// decimals implied by an Excel number format: "0.00_" -> 2, "0.0" -> 1, "0" -> 0
export function decimalsOf(numFmt) {
  if (!numFmt) return null;
  const m = /\.(0+)/.exec(String(numFmt));
  if (m) return m[1].length;
  return /(^|[^#0.])0([^0.]|$)/.test(String(numFmt)) || /^0/.test(String(numFmt)) ? 0 : null;
}
