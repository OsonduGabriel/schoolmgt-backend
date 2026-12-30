// Designs stored before the importer knew these labels kept the Excel sample value ("12" as every
// student's Roll No) or a blank (Class master). Binds the value cell when a design is read, so the
// school does not have to upload again and lose its designer edits.
import { normalise } from "./bindings.js";

const FIXES = [
  // a typed number is never right for a per-student roll number
  { label: /^roll ?(no|number|num)$/, field: "{{student.rollNo}}", replace: (t) => /^\s*\d*\s*$/.test(t) },
  // only fill a blank: a typed name is left alone
  { label: /^(class master(\/mistress)?|class mistress|form master|form teacher|titulaire)$/, field: "{{student.classMaster}}", replace: (t) => !t.trim() },
];

export function repairLayout(layout) {
  if (!layout?.blocks) return layout;
  const copy = structuredClone(layout);
  for (const block of copy.blocks) {
    if (block.type !== "grid") continue;
    for (const row of block.rows || []) {
      const cells = row.cells || [];
      cells.forEach((cell, i) => {
        const value = cells[i + 1];
        if (!value || value.parts || value.image || value.legend) return;
        const fix = FIXES.find((f) => f.label.test(normalise(cell.text || "")));
        if (!fix || !fix.replace(value.text || "")) return;
        value.text = fix.field;
        delete value.unmapped;
      });
    }
  }
  return copy;
}
