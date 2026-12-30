import test from "node:test";
import assert from "node:assert/strict";
import { repairLayout } from "../src/importer/repairLayout.js";
import { matchLabel } from "../src/importer/bindings.js";

test("labels with a dot before the colon are recognised", () => {
  assert.equal(matchLabel("ROLL No. :").tpl, "{{student.rollNo}}");
  assert.equal(matchLabel("Reg . No").tpl, "{{student.admissionNumber}}");
});

test("a stored design gets the roll number and class master fields", () => {
  const row = (...texts) => ({ cells: texts.map((text) => ({ text })) });
  const layout = { blocks: [{ type: "grid", rows: [row("ROLL No. :", "12"), row("CLASS MASTER", ""), row("CLASS MASTER", "Mr. X")] }] };
  const out = repairLayout(layout).blocks[0].rows.map((r) => r.cells[1].text);
  assert.deepEqual(out, ["{{student.rollNo}}", "{{student.classMaster}}", "Mr. X"]);
  assert.equal(layout.blocks[0].rows[0].cells[1].text, "12"); // the input is not changed
});
