import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {summarizeNaraConnectorEvidenceFreshness} from "../lib/nara/connector-evidence-freshness.ts";

const now="2026-11-06T10:00:00Z";
const buffer={
 provider:"buffer",channel:"linkedin",account_identity:"linkedin:garciloga",
 external_post_id:"buff_1",reported_text:"Actual corporate post",
 observed_at:"2026-11-06T09:54:00Z",provenance:"chatgpt_connector_attested"
};
const metricool={
 provider:"metricool",channel:"facebook",account_identity:"facebook:company",
 external_post_id:"met_1",reported_text:"Another corporate post",
 observed_at:"2026-11-06T09:55:00Z",provenance:"chatgpt_connector_attested"
};

test("Nara evidence shows a fresh sampled snapshot without granting autonomy",()=>{
 const report=summarizeNaraConnectorEvidenceFreshness([buffer,metricool],now);
 assert.equal(report.sampleFreshNow,true);
 assert.deepEqual(report.providerRows,{buffer:1,metricool:1});
 assert.equal(report.freshRows,2);
 assert.equal(report.staleRows,0);
 assert.equal(report.readOnly,true);
 assert.equal(report.automatedRefreshVerified,false);
 assert.equal(report.directProviderCoverageVerified,false);
 assert.equal(report.publisherHandoverAuthorized,false);
});

test("Nara evidence expires at 15 min and refuses missing providers",()=>{
 const old={...buffer,observed_at:"2026-11-06T09:44:59Z"};
 const stale=summarizeNaraConnectorEvidenceFreshness([old,metricool],now);
 assert.equal(stale.sampleFreshNow,false);
 assert.equal(stale.staleRows,1);
 const one=summarizeNaraConnectorEvidenceFreshness([metricool],now);
 assert.equal(one.sampleFreshNow,false);
 assert.equal(one.providerRows.buffer,0);
});

test("Nara evidence flags forged origins, future dates, absent text and duplicates",()=>{
 const altered=[{...buffer,provenance:"vercel_scheduled"},
   {...metricool,observed_at:"2026-11-06T10:02:00Z"},buffer];
 const r=summarizeNaraConnectorEvidenceFreshness(altered,now);
 assert.equal(r.invalidRows,2);
 assert.equal(r.sampleFreshNow,false);
 assert.equal(summarizeNaraConnectorEvidenceFreshness([
   buffer,{...metricool,reported_text:null}
 ],now).sampleFreshNow,false);
 assert.equal(summarizeNaraConnectorEvidenceFreshness([
   buffer,metricool,{...buffer}
 ],now).invalidRows,1);
});

test("Nara evidence blocks empty, capped, malformed and future inputs",()=>{
 assert.equal(summarizeNaraConnectorEvidenceFreshness([],now).sampleFreshNow,false);
 assert.throws(()=>summarizeNaraConnectorEvidenceFreshness({},now));
 assert.throws(()=>summarizeNaraConnectorEvidenceFreshness([], "invalid"));
 assert.throws(()=>summarizeNaraConnectorEvidenceFreshness(
   Array.from({length:101},()=>buffer),now));
 assert.equal(summarizeNaraConnectorEvidenceFreshness([
   {...buffer,account_identity:"tiktok:other"},metricool
 ],now).sampleFreshNow,false);
});

test("Nara owner endpoint exposes only a read-only freshness summary",()=>{
 const api=readFileSync(new URL(
   "../app/api/admin/nara-phase3-readiness/route.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL(
   "../app/components/nara-phase3-readiness.tsx",import.meta.url),"utf8");
 assert.match(api,/requireOwner\(user\.id\)/);
 assert.match(api,/consumeRateLimit\(/);
 assert.match(api,/summarizeNaraConnectorEvidenceFreshness/);
 assert.match(api,/connectorEvidenceFreshness/);
 assert.doesNotMatch(api,/export async function POST/);
 assert.match(ui,/Evidencia de conectores/);
 assert.match(ui,/No acredita actualización automática/);
});
