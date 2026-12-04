import test from "node:test";
import assert from "node:assert/strict";
import { pdfHasActiveContent } from "../lib/service360/pdf-safety.ts";

const pdf = (body) => Buffer.from(`%PDF-1.7\n${body}\n%%EOF`, "latin1");

test("plain PDFs pass", () => {
  assert.equal(pdfHasActiveContent(pdf("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj")), false);
  assert.equal(pdfHasActiveContent(pdf("<< /Type /Page /Contents 4 0 R /JSONish 1 >>")), false);
});

test("active content is rejected, including escaped names", () => {
  for (const body of [
    "<< /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>",
    "<< /AA << /O << /S /Launch /F (cmd.exe) >> >> >>",
    "<< /Names << /EmbeddedFiles 5 0 R >> >>",
    "<< /S /J#61vaScript >>",
    "<< /AcroForm << /XFA 7 0 R >> >>",
    "<< /S /SubmitForm /F (https://example.test) >>",
    "<</JS(x)>>",
  ]) assert.equal(pdfHasActiveContent(pdf(body)), true, body);
});
