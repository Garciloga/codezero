import test from 'node:test';
import assert from 'node:assert/strict';
import {generateReport} from '../lib/business-intelligence/engine.mjs';
import {liveSegmentsApproved,canReadSegment,canExportDetail,restrictReport,assertLiveReadModelV1,canReadBIOrganization} from '../lib/business-intelligence/privacy.mjs';
const organizationId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const sample=[
 {organization_id:organizationId,day:'2026-10-01',segment:'north',metric:'active_employees',value:1},
 {organization_id:organizationId,day:'2026-10-01',segment:'south',metric:'active_employees',value:2}
];
const full=()=>generateReport(sample,{organizationId,from:'2026-10-01',to:'2026-10-01',source:'live'});
test('live detail is disabled by default and release flag requires exact approval',()=>{
 assert.equal(liveSegmentsApproved({},organizationId),false);
 assert.equal(liveSegmentsApproved({GARCILOGA_BI_SEGMENTS_APPROVED:'true'},organizationId),false);
 assert.equal(liveSegmentsApproved({GARCILOGA_BI_SEGMENTS_APPROVED:'1'},organizationId),false);
 assert.equal(liveSegmentsApproved({GARCILOGA_BI_SEGMENTS_APPROVED:'1',GARCILOGA_BI_SEGMENT_ORG_ALLOWLIST:organizationId},organizationId),true);
 assert.equal(liveSegmentsApproved({GARCILOGA_BI_SEGMENTS_APPROVED:'1',GARCILOGA_BI_SEGMENT_ORG_ALLOWLIST:organizationId},'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),false);
 assert.equal(canReadSegment({mode:'live',segment:'north'},false),false);
 assert.equal(canReadSegment({mode:'live',segment:'all'},false),true);
 assert.equal(canExportDetail({mode:'live'},false),false);
 assert.equal(canExportDetail({mode:'simulated'},false),true);
});
test('unapproved live summaries retain safe totals but no segment names or records',()=>{
 const report=full();
 const protectedReport=restrictReport(report,false);
 assert.equal(protectedReport.measures.find(x=>x.key==='active_employees').value,3);
 assert.deepEqual(protectedReport.segments,[]);
 assert.deepEqual(protectedReport.breakdown,[]);
 assert.deepEqual(protectedReport.observations,[]);
 assert.equal(report.observations.length,2);
 assert.equal(report.segments.length,2);
 assert.ok(!JSON.stringify(protectedReport).includes('north'));
 assert.ok(!JSON.stringify(protectedReport).includes('south'));
});
test('live segment selection fails closed if privacy approval is absent',()=>{
 const report=generateReport(sample,{organizationId,from:'2026-10-01',to:'2026-10-01',source:'live',segment:'north'});
 assert.throws(()=>restrictReport(report,false),/LIVE_SEGMENTS_NOT_APPROVED/);
 assert.equal(restrictReport(report,true).observations.length,1);
});
test('simulated reports keep all example segments even without live approval',()=>{
 const report=generateReport(sample,{organizationId,from:'2026-10-01',to:'2026-10-01',source:'simulated'});
 assert.equal(restrictReport(report,false),report);
 assert.equal(canReadSegment({mode:'simulated',segment:'north'},false),true);
});

test('public BI v1 refuses accidental cohort rows even for approved organization',()=>{
 const valid=[{segment:'overall',value:3}];
 assert.equal(assertLiveReadModelV1(valid),valid);
 assert.throws(()=>assertLiveReadModelV1([{segment:'north',value:1}]),/LIVE_AGGREGATE_SCOPE_VIOLATION/);
 assert.throws(()=>assertLiveReadModelV1([{segment:'overall'},{segment:'south'}]),/LIVE_AGGREGATE_SCOPE_VIOLATION/);
 assert.throws(()=>assertLiveReadModelV1(null),/LIVE_AGGREGATE_SCOPE_VIOLATION/);
});

test('owner or admin must belong to exact organization and carry a caller-scoped client',()=>{
 const supabase={from:()=>({})};
 const valid={manager:true,company:{id:organizationId},membership:{role:'owner'},supabase};
 assert.equal(canReadBIOrganization(valid,organizationId),true);
 assert.equal(canReadBIOrganization(valid,organizationId.toUpperCase()),true);
 assert.equal(canReadBIOrganization({...valid,membership:{role:'admin'}},organizationId),true);
 assert.equal(canReadBIOrganization({...valid,company:{id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}},organizationId),false);
 assert.equal(canReadBIOrganization({...valid,manager:false},organizationId),false);
 assert.equal(canReadBIOrganization({...valid,membership:{role:'supervisor'}},organizationId),false);
 assert.equal(canReadBIOrganization({...valid,supabase:{auth:{}}},organizationId),false);
 assert.equal(canReadBIOrganization(null,organizationId),false);
 assert.equal(canReadBIOrganization(valid,'not-an-org'),false);
});
