import test from 'node:test';
import assert from 'node:assert/strict';
import {siteReadinessReport} from '../lib/nara/site-readiness.mjs';
const homepage={reachable:true,indexable:true};
const sitemap={reachable:true,urlCount:38};
test('verified QA + public sitemap makes manual sync possible, not completed',()=>{
  const result=siteReadinessReport({homepage,sitemap,qaStorageApproved:true});
  assert.equal(result.status,'ready_for_sitemap');
  assert.equal(result.recommendedNextStep,'sync_sitemap');
  assert.equal(result.canSyncSitemap,true);
  assert.equal(result.fullCoverageVerified,false);
  assert.equal(result.pagesStoredByThisDiagnostic,0);
});
test('site can bootstrap public homepage if sitemap unavailable',()=>{
  const result=siteReadinessReport({homepage,sitemap:{reachable:false,urlCount:0},qaStorageApproved:true});
  assert.equal(result.status,'partial_bootstrap_only');
  assert.equal(result.recommendedNextStep,'bootstrap_public_homepage');
  assert.equal(result.canSyncSitemap,false);
  assert.equal(result.canBootstrap,true);
});
test('production or unknown storage is never approved',()=>{
  const result=siteReadinessReport({homepage,sitemap,qaStorageApproved:false});
  assert.equal(result.status,'not_ready');
  assert.equal(result.recommendedNextStep,'configure_qa_preview');
  assert.equal(result.canSyncSitemap,false);
  assert.equal(result.canBootstrap,false);
});
test('non-indexable homepage cannot be treated as usable knowledge',()=>{
  const result=siteReadinessReport({homepage:{reachable:true,indexable:false},sitemap,qaStorageApproved:true});
  assert.equal(result.status,'not_ready');
  assert.equal(result.recommendedNextStep,'verify_homepage');
});
test('invalid, huge, and missing manifests never claim sitemap readiness',()=>{
  for (const urlCount of [-1,0,1001,NaN,'15']) {
    const result=siteReadinessReport({homepage,sitemap:{reachable:true,urlCount},qaStorageApproved:true});
    assert.equal(result.canSyncSitemap,false);
    assert.equal(result.sitemap.trusted,false);
    assert.equal(result.sitemap.publicUrlsFound,null);
  }
});
test('empty or malformed probes fail closed',()=>{
  const result=siteReadinessReport();
  assert.equal(result.status,'not_ready');
  assert.equal(result.canBootstrap,false);
  assert.equal(result.pagesStoredByThisDiagnostic,0);
  assert.equal(result.externalModelUsed,false);
});
