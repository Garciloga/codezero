import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { build } from "esbuild";

const result = await build({
  entryPoints: ["app/api/v1/timecards/history/export/route.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  plugins: [{
    name: "attendance-fixtures",
    setup(plugin) {
      plugin.onResolve({ filter: /time-tracking\/(server|attendance-history-server|page-context)$/ }, args =>
        ({ path: args.path.split("/").at(-1), namespace: "fixture" }));
      plugin.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
        contents: {
          server: `
            export const json=(body,status)=>Response.json(body,{status});
            export const ttActor=async(req,org)=>org==="qa"
              ? {org,admin:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{default_timezone:"UTC"}})})})})}}
              : {error:json({error:"FORBIDDEN"},403)};
          `,
          "attendance-history-server": `
            export const loadAttendanceHistory=async(actor,id)=>id==="self" || id==="unicode"
              ? {status:"ok",timeZone:"UTC",employee:{displayName:id==="unicode"?"李":"García",employeeNumber:"0001"},
                 history:{days:[],summary:{workedMinutes:0,expectedMinutes:0,overtimeMinutes:0}}}
              : id==="large" ? {status:"error",code:"HISTORY_TOO_LARGE"} : {status:"forbidden"};
          `,
          "page-context": 'export const EXCEPTION_LABEL={}, PUNCH_LABEL={}, TT_DEFAULT_TIMEZONE="UTC";',
        }[path],
      }));
    },
  }],
});
const { GET } = await import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].text).toString("base64"));
function request({ org = "qa", employee = "self", format, from = "2026-11-01" } = {}) {
  const q = new URLSearchParams({ organizationId: org, employeeId: employee, desde: from, hasta: "2026-11-30" });
  if (format !== undefined) q.set("format", format);
  return GET(new Request("https://example.test/api/v1/timecards/history/export?" + q));
}

test("reuses existing CSV and serves native private downloads with a digest", async () => {
  const csv = await request();
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-type"), /^text\/csv/);
  assert.match(await csv.text(), /^"Fecha","Turno programado"/);
  for (const [format,mime,magic] of [
    ["xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","PK"],
    ["pdf","application/pdf","%PDF"],
  ]) {
    const response = await request({ format });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), mime);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.match(response.headers.get("content-disposition"), new RegExp("\\." + format + '"$'));
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.subarray(0, magic.length).toString(), magic);
    assert.equal(response.headers.get("x-content-sha256"), createHash("sha256").update(bytes).digest("hex"));
  }
});

test("denies unauthorized scope and returns explicit errors without attachments", async () => {
  for (const [options, status] of [
    [{ org: "other", format: "xlsx" }, 403],
    [{ employee: "other", format: "pdf" }, 404],
    [{ employee: "large", format: "xlsx" }, 413],
    [{ employee: "unicode", format: "pdf" }, 422],
    [{ format: "zip" }, 400],
    [{ from: "invalid", format: "xlsx" }, 400],
  ]) {
    const response = await request(options);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("content-disposition"), null);
  }
});
