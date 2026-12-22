// Unit tests for the Excel importer: node --test tests/importer.test.js
// A small report card is built in memory, so no file is needed.
import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { importWorkbook, listSheets } from "../src/importer/index.js";

async function card({ groups = true } = {}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Report Card Term 1");
  const rows = [];
  ws.getCell("A1").value = "FULL NAMES:"; ws.mergeCells("B1:D1"); ws.getCell("B1").value = { formula: "VLOOKUP(1,Database!A:B,2,0)" };
  ws.getCell("E1").value = "CLASS :"; ws.getCell("F1").value = "FORM 1";
  ws.getCell("A2").value = "Academic Year"; ws.getCell("B2").value = "2023/2024";
  ws.getCell("A3").value = "FIRST TERM PROGRESS REPORT CARD";
  ["Subjects", "Teacher's Name", "SEQ1", "SEQ2", "AV", "Coef", "Total", "Remarks"].forEach((h, i) => { ws.getCell(5, i + 1).value = h; });
  let r = 6;
  const subject = (name) => {
    ws.getCell(r, 1).value = name; ws.getCell(r, 2).value = "SMITH";
    ws.getCell(r, 3).value = { formula: "1" }; ws.getCell(r, 4).value = { formula: "2" };
    ws.getCell(r, 5).value = { formula: `AVERAGE(C${r},D${r})` }; ws.getCell(r, 6).value = 5;
    ws.getCell(r, 7).value = { formula: `PRODUCT(E${r},F${r})` }; ws.getCell(r, 8).value = { formula: "IF(G6>=80,\"CVWA\",\"CNA\")" };
    r++;
  };
  const total = (label) => { ws.getCell(r, 1).value = label; ws.getCell(r, 6).value = { formula: "SUM(F6:F7)" }; ws.getCell(r, 7).value = { formula: "SUM(G6:G7)" }; ws.getCell(r, 8).value = "Average:"; ws.getCell(r, 9).value = { formula: "G8/F8" }; r++; };
  if (groups) {
    ws.getCell(r++, 1).value = "ARTS SUBJECTS"; subject("ENGLISH"); subject("FRENCH"); total("TOTAL");
    ws.getCell(r++, 1).value = "SCIENCE SUBJECTS"; subject("MATHS"); subject("BIOLOGY"); total("TOTAL");
  } else { subject("ENGLISH"); subject("FRENCH"); }
  total("GRAND TOTAL");
  ws.getCell(r + 1, 1).value = "Position"; ws.getCell(r + 1, 2).value = { formula: "VLOOKUP(1,Database!A:E,5,0)" };
  ws.getCell(r + 2, 1).value = "Done in Mutengene, the 15th December 2023";
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const flat = (layout) => JSON.stringify(layout);

test("sheets: the card sheet is suggested", async () => {
  const sheets = await listSheets(await card());
  assert.equal(sheets.length, 1);
  assert.equal(sheets[0].suggested, true);
});

test("labels, term and year become fields; typed names are replaced", async () => {
  const { layout, report } = await importWorkbook(await card(), { schoolName: "X" });
  const text = flat(layout);
  assert.ok(text.includes("{{student.fullName|upper}}"));
  assert.ok(text.includes("{{student.className}}"));
  assert.ok(text.includes("{{term.session}}"));
  assert.ok(text.includes("{{term.name|upper}} PROGRESS REPORT CARD"));
  assert.ok(text.includes("{{summary.positionOrdinal|dash}}"));
  assert.ok(text.includes("Done in {{term.issuedAt}}"));
  assert.ok(!text.includes("2023/2024") && !text.includes("FIRST TERM"));
  assert.equal(report.table.groups, 2);
  assert.equal(report.table.assessmentColumns, 2);
  assert.equal(report.table.grandTotal, true);
});

test("the subject table becomes repeating groups and subjects with one sequence column", async () => {
  const { layout } = await importWorkbook(await card());
  const table = layout.blocks.find((b) => b.type === "grid" && b.rows.some((r) => r.repeat));
  assert.equal(table.cols.filter((c) => c.eachAssessment).length, 1);
  const groups = table.rows.find((r) => r.repeat === "groups");
  assert.ok(groups.rows.some((r) => r.repeat === "subjects"));
  const subjectRow = groups.rows.find((r) => r.repeat === "subjects").rows[0];
  const texts = subjectRow.cells.map((c) => c.text);
  assert.ok(texts.includes("{{subject.name|upper}}"));
  assert.ok(texts.includes("{{subject.coefficient}}"));
  assert.ok(texts.some((t) => t && t.startsWith("{{subject.total")));
  assert.ok(texts.includes("{{subject.remark}}"));
  assert.ok(subjectRow.cells.some((c) => c.eachAssessment && c.text.includes("{{score")));
  const header = table.rows[0];
  assert.ok(header.cells.some((c) => c.eachAssessment && c.text === "{{assessment.label}}"));
  assert.ok(flat(groups).includes("{{group.totalCoef}}") && flat(groups).includes("{{group.average"));
  assert.ok(flat(table.rows[table.rows.length - 1]).includes("{{summary.grandTotal"));
  // typed sample values never survive
  assert.ok(!flat(table).includes("ENGLISH") && !flat(table).includes("SMITH"));
});

test("a card without group rows repeats subjects directly", async () => {
  const { layout, report } = await importWorkbook(await card({ groups: false }));
  const table = layout.blocks.find((b) => b.type === "grid" && b.rows.some((r) => r.repeat));
  assert.ok(table.rows.some((r) => r.repeat === "subjects"));
  assert.ok(!table.rows.some((r) => r.repeat === "groups"));
  assert.equal(report.table.groups, 0);
});

test("a sheet without a subject table still imports, with a warning", async () => {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Letter").getCell("A1").value = "Hello";
  const { warnings, layout } = await importWorkbook(Buffer.from(await wb.xlsx.writeBuffer()));
  assert.ok(warnings.some((w) => /subject table/i.test(w)));
  assert.equal(layout.blocks.length, 1);
});

test("bad input is refused with a clear message", async () => {
  await assert.rejects(importWorkbook(Buffer.from("hello world, not a zip")), /not an Excel/i);
  await assert.rejects(importWorkbook(await card(), { sheetName: "Nope" }), /no sheet called/i);
});

test("typed braces are never read as fields", async () => {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("S").getCell("A1").value = "price {{student.fullName}}";
  const { layout } = await importWorkbook(Buffer.from(await wb.xlsx.writeBuffer()));
  assert.ok(!flat(layout).includes("{{student.fullName}}"));
});

test("a formula the importer cannot place is flagged for the designer", async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("S");
  ws.getCell("A1").value = "Remarks";
  ws.getCell("C3").value = { formula: "SOMETHING(1,2)" };
  const { layout, warnings } = await importWorkbook(Buffer.from(await wb.xlsx.writeBuffer()));
  assert.ok(JSON.stringify(layout).includes('"unmapped":"C3"'));
  assert.ok(warnings.some((w) => w.includes("C3")));
});
