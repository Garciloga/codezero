import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../docs/business-intelligence/schema-review.sql',import.meta.url),'utf8');
test('proposed BI schema touches only self-owned tables and views',()=>{
 const ddl=source.split('\n').filter(s=>/^\s*(CREATE|ALTER|DROP|REVOKE|GRANT|COMMENT)\s/i.test(s)&&!/^\s*--/.test(s)).join('\n');
 assert.doesNotMatch(ddl,/\bALTER TABLE\s+public\.(?:profiles|organizations|organization_memberships|support_tickets|stripe_webhook_events)\b/i);
 assert.match(source,/CREATE TABLE public\.bi_daily_metrics_v1/i);
 assert.match(source,/CREATE VIEW public\.organization_bi_daily_v1/i);
 assert.doesNotMatch(source,/\bSECURITY DEFINER\b/i);
});
test('view remains security invoker and grants only authenticated reads',()=>{
 assert.match(source,/security_invoker\s*=\s*true/i);
 assert.match(source,/ENABLE ROW LEVEL SECURITY/i);
 assert.match(source,/FORCE ROW LEVEL SECURITY/i);
 assert.match(source,/REVOKE ALL ON public\.bi_daily_metrics_v1 FROM PUBLIC, anon, authenticated/i);
 assert.match(source,/GRANT SELECT ON public\.bi_daily_metrics_v1 TO authenticated/i);
 assert.doesNotMatch(source,/\bGRANT (?:ALL|INSERT|UPDATE|DELETE)\b/i);
});
test('RLS restricts to owner/admin active membership and active organizations',()=>{
 assert.match(source,/m\.role IN \('owner','admin'\)/);
 assert.match(source,/m\.active IS TRUE/);
 assert.match(source,/o\.active IS TRUE/);
 assert.match(source,/p\.status='active'/);
 assert.match(source,/auth\.uid\(\)/);
});
test('BI integers cannot exceed safe precision for JS consumers',()=>{
 assert.match(source,/CHECK\(value >= 0 AND value <= 9007199254740991\)/);
 assert.match(source,/PRIMARY KEY\(organization_id,day,segment,metric\)/);
});

test('SQL v1 enforces organization totals, not granular cohorts through PostgREST',()=>{
 assert.match(source,/segment\s*=\s*'overall'/);
 assert.doesNotMatch(source,/segment\s*<>\s*'all'/);
 assert.match(source,/security_invoker\s*=\s*true/);
});
