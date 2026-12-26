/** Read-only smoke test for a synthetic attendance fixture in Garciloga QA. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { request } from "playwright";

const qaRef = "lfbviwinvgcydgcpfezp";
const required = key => {
  const value = process.env["ATTENDANCE_QA_" + key];
  assert.ok(value, "Missing ATTENDANCE_QA_" + key);
  return value;
};
const uuid = key => {
  const value = required(key);
  assert.ok(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value), "Invalid " + key);
  return value;
};
const date = key => {
  const value = required(key);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(value), "Invalid " + key);
  return value;
};

const target = new URL(required("BASE_URL"));
assert.ok(target.protocol === "https:" && target.hostname.endsWith(".vercel.app") &&
  target.pathname === "/" && !target.search && !target.hash && !target.username && !target.password && !target.port, "Use the isolated QA Preview origin");
const state = JSON.parse(await readFile(required("STORAGE_STATE"), "utf8"));
assert.ok(state.cookies?.some(cookie =>
  new RegExp("^sb-" + qaRef + "-auth-token(?:\\.\\d+)?$").test(cookie.name) &&
  target.hostname === cookie.domain.replace(/^\./, "")), "A valid cookie for this Preview and QA project is required");

const query = new URLSearchParams({
  organizationId: uuid("ORGANIZATION_ID"), verifiedBranchId: uuid("BRANCH_ID"),
  scope: "organization", desde: date("FROM"), hasta: date("TO"),
});
const endpoint = "/api/v1/timecards/history/export?";
const context = await request.newContext({baseURL:target.origin,storageState:state});
const anonymous = await request.newContext({baseURL:target.origin});
try {
  const get = (client,format) => client.get(endpoint + query + "&format=" + format,{maxRedirects:0});
  const denied = await get(anonymous,"preview");
  assert.equal(denied.status(),401,"Anonymous access must be denied");
  const response = await get(context,"preview");
  assert.equal(response.status(),200,"Owner/admin preview must succeed");
  const preview = await response.json();
  assert.ok(preview.total > 0 && preview.total <= preview.limits.pdf,"Choose a positive fixture within the PDF limit");
  assert.equal(preview.rows.length,Math.min(preview.total,25),"Preview row count must match");
  const originalColumns = ["Entrada original UTC","Recepción de entrada UTC","Zona horaria de entrada",
    "Salida original UTC","Recepción de salida UTC","Zona horaria de salida"].map(header=>preview.headers.indexOf(header));
  assert.ok(originalColumns.every(index=>index!==-1),"Missing original punch column");
  assert.ok(preview.rows.some(row=>originalColumns.every((index,column)=>{
    const value=row[index];
    return typeof value==="string" && (column%3===2 ? value.length>0 : Number.isFinite(Date.parse(value)));
  })),"Choose a fixture with original entry and exit timestamps in the preview");
  const verified = preview.headers.indexOf("Presencia de entrada");
  assert.ok(verified !== -1 && preview.rows.every(row=>row[verified]==="Verificada"),"Expected verified entry evidence");
  for(const [format,mime,magic] of [
    ["csv","text/csv","\uFEFF"],["xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","PK"],["pdf","application/pdf","%PDF"],
  ]){
    const download = await get(context,format);
    assert.equal(download.status(),200,"Download failed for " + format);
    const headers = download.headers();
    assert.ok(headers["content-type"]?.startsWith(mime),"Unexpected download content type");
    assert.ok(headers["content-disposition"]?.includes("." + format + '"'),"Expected attachment");
    const bytes = await download.body();
    assert.ok(bytes.subarray(0,Buffer.byteLength(magic)).equals(Buffer.from(magic)),"Unexpected file signature");
    if(format!=="csv")assert.equal(headers["x-content-sha256"],createHash("sha256").update(bytes).digest("hex"));
  }
  console.log("PASS anonymous denial, verified branch preview, original punches and three download formats");
} finally {
  await Promise.all([context.dispose(),anonymous.dispose()]);
}
