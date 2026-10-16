import test from "node:test";
import assert from "node:assert/strict";
import { crmCsv, crmCsvCell } from "../lib/crm/reports.ts";

test("CSV neutralizes formulas, embedded quotes and line breaks",()=>{
  assert.equal(crmCsvCell("=HYPERLINK(\"https://example.com\")"),"\"'=HYPERLINK(\"\"https://example.com\"\")\"");
  assert.equal(crmCsvCell(" +SUM(A1:A9)"),"\"'+SUM(A1:A9)\"");
  assert.equal(crmCsvCell("＠command"),"\"'＠command\"");
  assert.equal(crmCsvCell("Empresa, S.A."),"\"Empresa, S.A.\"");
  assert.equal(crmCsvCell("Línea\r\nDos"),"\"Línea  Dos\"");
  assert.equal(crmCsvCell(null),"\"\"");
});
test("CSV uses only allowlisted fields and includes an Excel-readable BOM",()=>{
  const out=crmCsv(["company_name","amount_cents"],[
    {company_name:"Acme",amount_cents:10000,secret:"never exported"},
    {company_name:"=CMD()",amount_cents:0},
  ]);
  assert.ok(out.startsWith("\uFEFF\"company_name\",\"amount_cents\"\r\n"));
  assert.ok(out.includes("\"'=CMD()\",\"0\""));
  assert.equal(out.includes("never exported"),false);
  assert.equal(out.split("\r\n").length,4);
});
test("CSV rejects oversized pages and untrusted dynamic column identifiers",()=>{
  assert.throws(()=>crmCsv(["unsafe-column"],[]));
  assert.throws(()=>crmCsv([],[]));
  assert.throws(()=>crmCsv(["id"],Array.from({length:501},()=>({id:"a"}))));
});
