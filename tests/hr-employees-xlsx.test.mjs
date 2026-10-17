import test from "node:test";
import assert from "node:assert/strict";
import { crc32 } from "node:zlib";
import { previewEmployeeXlsx } from "../lib/hr-employees/xlsx.ts";
import { HrError } from "../lib/hr-employees/domain.ts";

function zip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, text] of Object.entries(entries)) {
    const file = Buffer.from(name, "utf8"), data = Buffer.isBuffer(text) ? text : Buffer.from(text, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(file.length, 26);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    locals.push(local, file, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(file.length, 28);
    central.writeUInt32LE(crc32(data), 16);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, file);
    offset += 30 + file.length + data.length;
  }
  const directory = Buffer.concat(centrals), body = Buffer.concat(locals);
  const footer = Buffer.alloc(22);
  footer.writeUInt32LE(0x06054b50, 0);
  footer.writeUInt16LE(Object.keys(entries).length, 8);
  footer.writeUInt16LE(Object.keys(entries).length, 10);
  footer.writeUInt32LE(directory.length, 12);
  footer.writeUInt32LE(body.length, 16);
  return Buffer.concat([body, directory, footer]);
}
function workbook(rows) {
  const sheet = '<worksheet><sheetData>' +
    rows.map((values, i) => '<row r="' + (i + 1) + '">' +
      values.map((v, col) =>
        '<c r="' + String.fromCharCode(65 + col) + (i + 1) + '" t="inlineStr"><is><t>' + v + '</t></is></c>'
      ).join("") + '</row>').join("") + '</sheetData></worksheet>';
  return {
    "[Content_Types].xml": '<Types/>',
    "xl/workbook.xml": '<workbook><sheets><sheet name="Employees" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": sheet,
  };
}
const header = ["code", "full_name", "email", "job_title", "department", "team", "start_date"];
test("XLSX employee sheet produces normalized preview without contacting external services", () => {
  const bytes = zip(workbook([
    header,
    ["E01", "Ana", "ANA@example.com", "Analista", "Ops", "Norte", "2026-01-02"],
    ["E02", "Pedro", "pedro@example.com", "Gerente", "Ventas", "Sur", "2026-02-03"],
  ]));
  const result = previewEmployeeXlsx(bytes);
  assert.equal(result.valid.length, 2);
  assert.equal(result.errors.length, 0);
  assert.equal(result.valid[0].email, "ana@example.com");
  assert.equal(result.valid[1].team, "Sur");
});
test("XLSX reports duplicate employee identifiers already owned by organization", () => {
  const file = zip(workbook([header, ["E01", "Ana", "ana@example.com", "Analista", "Ops", "Norte", "2026-01-02"]]));
  const existing = [{ code: "e01", email: "someone@example.com", status: "inactive" }];
  const result = previewEmployeeXlsx(file, existing);
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].code, "HR_DUPLICATE_EMPLOYEE");
});
test("XLSX rejects formulas, malformed ZIPs and oversized files", () => {
  const parts = workbook([header]);
  parts["xl/worksheets/sheet1.xml"] = parts["xl/worksheets/sheet1.xml"].replace("</sheetData>", '<row r="2"><c r="A2"><f>1+1</f><v>2</v></c></row></sheetData>');
  assert.throws(() => previewEmployeeXlsx(zip(parts)), e => e instanceof HrError && e.code === "HR_XLSX_INVALID");
  assert.throws(() => previewEmployeeXlsx(Buffer.from("not a zip")), HrError);
  assert.throws(() => previewEmployeeXlsx(Buffer.alloc(9_000_000)), HrError);
});

test("XLSX rejects CRC-tampered data even if ZIP layout and sizes are valid", () => {
  const bytes = zip(workbook([header,
    ["E01","Ana","ana@example.com","Analista","Ops","Norte","2026-01-02"]]));
  const copy = Buffer.from(bytes);
  const position = copy.indexOf(Buffer.from("ana@example.com"));
  assert.ok(position > 0);
  copy[position] = "x".charCodeAt(0);
  assert.throws(() => previewEmployeeXlsx(copy), err =>
    err instanceof HrError && err.code === "HR_XLSX_INVALID");
});
test("XLSX rejects namespaced formula cells even when their cached result looks safe", () => {
  const parts = workbook([header]);
  parts["xl/worksheets/sheet1.xml"] = parts["xl/worksheets/sheet1.xml"]
    .replace("</sheetData>", '<row r="2"><c r="A2"><x:f>2+2</x:f><v>4</v></c></row></sheetData>');
  assert.throws(() => previewEmployeeXlsx(zip(parts)), err =>
    err instanceof HrError && err.code === "HR_XLSX_INVALID");
});


test("XLSX accepts equivalent safely-scoped worksheet relationship formats", () => {
  for (const target of [
    "/xl/worksheets/sheet1.xml",
    "xl/worksheets/sheet1.xml",
    "worksheets/sheet1.xml",
  ]) {
    const archive = workbook([
      header,
      ["E11","María","maria@example.com","Líder","Ops","Centro","2026-03-01"],
    ]);
    archive["xl/_rels/workbook.xml.rels"] =
      archive["xl/_rels/workbook.xml.rels"].replace('Target="worksheets/sheet1.xml"',
        'Target="' + target + '"');
    const preview = previewEmployeeXlsx(zip(archive));
    assert.equal(preview.valid.length, 1, target);
    assert.equal(preview.valid[0].code, "E11", target);
  }
});
test("XLSX rejects worksheet relationships that escape the allowed workbook directory", () => {
  const archive = workbook([header]);
  archive["xl/_rels/workbook.xml.rels"] =
    archive["xl/_rels/workbook.xml.rels"].replace('Target="worksheets/sheet1.xml"',
      'Target="../../evil.xml"');
  assert.throws(() => previewEmployeeXlsx(zip(archive)), err =>
    err instanceof HrError && err.code === "HR_XLSX_INVALID");
});

function workbookWithNumericDate(serial, use1904 = false) {
  const w = workbook([
    header,
    ["D01","Elena","elena@example.com","Analista","Ops","Centro","2000-01-01"],
  ]);
  w["xl/worksheets/sheet1.xml"] = w["xl/worksheets/sheet1.xml"]
    .replace('<c r="G2" t="inlineStr"><is><t>2000-01-01</t></is></c>',
      '<c r="G2"><v>' + serial + '</v></c>');
  if (use1904) w["xl/workbook.xml"] = w["xl/workbook.xml"]
    .replace("<workbook>", '<workbook><workbookPr date1904="1"/>');
  return zip(w);
}
test("Excel 1900 numeric dates account for the leap-year bug without shifting January/February", () => {
  for (const [serial, expected] of [
    [1,"1900-01-01"], [59,"1900-02-28"],
    [61,"1900-03-01"], [2958465,"9999-12-31"],
  ]) {
    const preview = previewEmployeeXlsx(workbookWithNumericDate(serial));
    assert.equal(preview.valid.length, 1, "serial " + serial);
    assert.equal(preview.valid[0].startDate, expected, "serial " + serial);
  }
});
test("XLSX rejects Excel's fictitious 1900-02-29 numeric serial", () => {
  assert.throws(() => previewEmployeeXlsx(workbookWithNumericDate(60)), error =>
    error instanceof HrError && error.code === "HR_XLSX_INVALID");
});
test("Excel 1904 numeric dates permit zero and have an independent maximum", () => {
  for (const [serial, expected] of [
    [0,"1904-01-01"], [1,"1904-01-02"],
    [2957003,"9999-12-31"],
  ]) {
    const preview = previewEmployeeXlsx(workbookWithNumericDate(serial,true));
    assert.equal(preview.valid[0].startDate, expected, "serial " + serial);
  }
  assert.throws(() => previewEmployeeXlsx(workbookWithNumericDate(2957004,true)), error =>
    error instanceof HrError && error.code === "HR_XLSX_INVALID");
});

test("XLSX rejects archive entries when ZIP local and directory names disagree", () => {
  const file = zip(workbook([header, [
    "E19","Rosa","rosa@example.com","Analista","Ops","Norte","2026-01-02",
  ]]));
  const copy = Buffer.from(file);
  const index = copy.indexOf(Buffer.from("xl/worksheets/sheet1.xml","utf8"));
  assert.ok(index >= 0);
  copy[index] = "y".charCodeAt(0);
  assert.throws(() => previewEmployeeXlsx(copy), error =>
    error instanceof HrError && error.code === "HR_XLSX_INVALID");
});

test("XLSX rejects mismatched ZIP general-purpose flags, including forged encryption markers", () => {
  const original = zip(workbook([
    header, ["E21","Ana","ana@example.com","Analista","Ops","Norte","2026-06-01"],
  ]));
  const corruptedLocal = Buffer.from(original);
  // First local ZIP header is at offset zero; general purpose bit flags are +6.
  corruptedLocal.writeUInt16LE(1, 6);
  assert.throws(() => previewEmployeeXlsx(corruptedLocal), error =>
    error instanceof HrError && error.code === "HR_XLSX_INVALID");

  const corruptedCentral = Buffer.from(original);
  const central = corruptedCentral.indexOf(Buffer.from([0x50,0x4b,0x01,0x02]));
  assert.ok(central >= 0);
  corruptedCentral.writeUInt16LE(1 << 11, central + 8);
  assert.throws(() => previewEmployeeXlsx(corruptedCentral), error =>
    error instanceof HrError && error.code === "HR_XLSX_INVALID");
});

test("XLSX rejects XML comments and CDATA that could be misread as employee rows", () => {
  const contents = workbook([
    header, ["E22","Carmen","carmen@example.com","Analista","Ops","Sur","2026-06-01"],
  ]);
  const ghost = '<row r="3"><c r="A3" t="inlineStr"><is><t>FORGED</t></is></c></row>';
  for (const masked of [
    '<!--' + ghost + '-->',
    '<![CDATA[' + ghost + ']]>',
  ]) {
    const modified = {...contents};
    modified["xl/worksheets/sheet1.xml"] = modified["xl/worksheets/sheet1.xml"]
      .replace("</sheetData>", masked + "</sheetData>");
    assert.throws(() => previewEmployeeXlsx(zip(modified)), error =>
      error instanceof HrError && error.code === "HR_XLSX_INVALID");
  }
});

test("XLSX rejects rows outside sheetData and multiple sheetData sections", () => {
  const basic = workbook([
    header, ["E30","Mara","mara@example.com","Analista","Ops","Norte","2026-01-03"],
  ]);
  const ghost = '<row r="3"><c r="A3" t="inlineStr"><is><t>GHOST</t></is></c></row>';
  const outside = {...basic};
  outside["xl/worksheets/sheet1.xml"] =
    outside["xl/worksheets/sheet1.xml"].replace("</worksheet>", ghost + "</worksheet>");
  assert.throws(() => previewEmployeeXlsx(zip(outside)), e =>
    e instanceof HrError && e.code === "HR_XLSX_INVALID");

  const repeated = {...basic};
  repeated["xl/worksheets/sheet1.xml"] =
    repeated["xl/worksheets/sheet1.xml"].replace(
      "</worksheet>", "<sheetData>" + ghost + "</sheetData></worksheet>");
  assert.throws(() => previewEmployeeXlsx(zip(repeated)), e =>
    e instanceof HrError && e.code === "HR_XLSX_INVALID");

  const empty = {...basic};
  empty["xl/worksheets/sheet1.xml"] = "<worksheet><sheetData/></worksheet>";
  assert.throws(() => previewEmployeeXlsx(zip(empty)), e =>
    e instanceof HrError && e.code === "HR_XLSX_INVALID");
});

test("XLSX rejects unexpected markup instead of silently discarding rows or cells", () => {
  const base = workbook([
    header, ["E40","Estela","estela@example.com","Analista","Ops","Centro","2026-02-05"],
  ]);
  const sheetPath = "xl/worksheets/sheet1.xml";
  for (const inserted of [
    '<row r="3"/>',
    '</row>',
    '<unknown/>',
    '<row r="3"><row r="4"></row></row>',
  ]) {
    const modified = {...base};
    modified[sheetPath] = modified[sheetPath].replace(
      "</sheetData>", inserted + "</sheetData>");
    assert.throws(() => previewEmployeeXlsx(zip(modified)), error =>
      error instanceof HrError && error.code === "HR_XLSX_INVALID",
      "unexpected markup: " + inserted);
  }
  for (const inserted of [
    '<unexpected/>',
    '<c r="B2" t="inlineStr"><is><t>hidden</t></is>',
    '</c>',
  ]) {
    const modified = {...base};
    modified[sheetPath] = modified[sheetPath].replace(
      "</row></sheetData>", inserted + "</row></sheetData>");
    assert.throws(() => previewEmployeeXlsx(zip(modified)), error =>
      error instanceof HrError && error.code === "HR_XLSX_INVALID",
      "unexpected cell markup: " + inserted);
  }
});

test("XLSX rejects malformed entities but accepts escaped ampersands in names", () => {
  for (const invalidName of [
    "Ana &ghost; López",
    "Ana <invalid> López",
    "Ana & López",
    "Ana &amp López",
    "Ana &#0; López",
    "Ana &#x110000; López",
  ]) {
    const bytes = zip(workbook([
      header, ["E41", invalidName, "ana@example.com", "Analista", "Ops", "Norte", "2026-02-05"],
    ]));
    assert.throws(() => previewEmployeeXlsx(bytes), error =>
      error instanceof HrError && error.code === "HR_XLSX_INVALID",
      "invalid XML entity: " + invalidName);
  }
  const valid = zip(workbook([
    header, ["E42", "Ana &amp; Sol", "ana@example.com", "Analista", "Ops", "Norte", "2026-02-05"],
  ]));
  const preview = previewEmployeeXlsx(valid);
  assert.equal(preview.errors.length, 0);
  assert.equal(preview.valid[0].fullName, "Ana & Sol");
});

test("XLSX rejects invalid UTF-8 bytes instead of replacing employee name characters", () => {
  const parts = workbook([
    header, ["E43","María","maria@example.com","Analista","Ops","Norte","2026-02-05"],
  ]);
  // Use raw invalid UTF-8 bytes and a correctly checksummed ZIP fixture:
  // corrupting a zipped entry without updating its CRC tests only the ZIP layer.
  const original = Buffer.from(parts["xl/worksheets/sheet1.xml"], "utf8");
  const name = Buffer.from("María", "utf8");
  const index = original.indexOf(name);
  assert.ok(index >= 0);
  const malformed = Buffer.concat([
    original.subarray(0, index),
    Buffer.from([0x4d, 0x61, 0xc3, 0x28, 0x61]),
    original.subarray(index + name.length),
  ]);
  const archive = zip({...parts, ["xl/worksheets/sheet1.xml"]: malformed});
  assert.throws(() => previewEmployeeXlsx(archive), error =>
    error instanceof HrError && error.code === "HR_XLSX_INVALID");
});

test("XLSX rejects ambiguous or hidden cell payloads and blank shared-string references", () => {
  const original = workbook([
    header, ["E51","Aurora","aurora@example.com","Analista","Ops","Centro","2026-07-01"],
  ]);
  const sheetPath = "xl/worksheets/sheet1.xml";
  const originalCell = '<c r="A2" t="inlineStr"><is><t>E51</t></is></c>';
  assert.ok(original[sheetPath].includes(originalCell));
  for (const malformed of [
    '<c r="A2" t="inlineStr"><is><t>E51</t></is><extra>HIDDEN</extra></c>',
    '<c r="A2" t="inlineStr"><is><t>E51</t><extra>HIDDEN</extra></is></c>',
    '<c r="A2" t="s"><v>0</v><v>1</v></c>',
    '<c r="A2" t="s"/>',
    '<c r="A2" t="s"><v></v></c>',
    '<c r="A2" t="n"><v>51</v><v>52</v></c>',
  ]) {
    const modified = {...original};
    modified[sheetPath] = modified[sheetPath].replace(originalCell, malformed);
    assert.throws(() => previewEmployeeXlsx(zip(modified)), error =>
      error instanceof HrError && error.code === "HR_XLSX_INVALID",
      "conflicting cell payload: " + malformed);
  }
  const rich = {...original};
  rich[sheetPath] = rich[sheetPath].replace(originalCell,
    '<c r="A2" t="inlineStr"><is><r><t>E</t></r><r><t>51</t></r></is></c>');
  const result = previewEmployeeXlsx(zip(rich));
  assert.equal(result.errors.length, 0);
  assert.equal(result.valid[0].code, "E51");
});
