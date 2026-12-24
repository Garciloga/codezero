import test from 'node:test';
import assert from 'node:assert/strict';
import {
 ENTERPRISE_FEATURE_MAPPING,NON_BUNDLED_EXTERNAL_SERVICES,
 auditEnterpriseFeatureMapping,proposalBundleDetails,proposalModuleDetails
} from '../lib/enterprise-feature-mapping-proposal.ts';

test('every premium module has a unique and valid canonical mapping',()=>{
 const audit=auditEnterpriseFeatureMapping();
 assert.equal(audit.valid,true,JSON.stringify(audit));
 assert.equal(audit.moduleCount,6);
 assert.equal(audit.mappedModuleCount,6);
 assert.equal(audit.modulesNeedingInventory.length,3);
});
test('workforce maps implemented paths while keeping commercial gaps closed',()=>{
 const d=proposalModuleDetails('workforce_pro');
 assert.equal(d.readyToSell,false);
 assert.equal(d.features.length,5);
 assert.equal(d.features.filter(f=>f.linkedToExistingCommercialCatalog).length,3);
 assert.equal(d.features.filter(f=>f.stage==='planned').length,0);
 assert.ok(d.gaps.includes('COMMERCIAL_RECONCILIATION:workforce.timeoff.manage'));
 assert.equal(d.features.find(f=>f.featureId==='workforce.timeoff.manage').routePattern,'/time-off');
 assert.equal(d.features.find(f=>f.featureId==='workforce.documents.manage').routePattern,'/documentos');
});
test('external headhunting and opportunities cannot leak into a bundle',()=>{
 const allMapped=new Set(ENTERPRISE_FEATURE_MAPPING.flatMap(m=>m.featureIds));
 for(const id of NON_BUNDLED_EXTERNAL_SERVICES)assert.equal(allMapped.has(id),false);
 const complete=proposalBundleDetails('complete');
 assert.equal(complete.readyToSell,false);
 assert.equal(complete.modules.length,6);
 assert.ok(complete.modules.every(m=>m.readyToSell===false));
});
test('modules absent from canonical inventory remain gaps, never fabricated routes',()=>{
 for(const key of ['harkat_commercial','finance_pro','nara_copilot']){
  const d=proposalModuleDetails(key);
  assert.equal(d.mapping.status,'needs_inventory');
  assert.equal(d.features.length,0);
  assert.ok(d.gaps.includes('MISSING_INVENTORY'));
 }
 assert.throws(()=>proposalModuleDetails('invalid'),/UNKNOWN_MODULE_MAPPING/);
 assert.throws(()=>proposalBundleDetails('invalid'),/UNKNOWN_BUNDLE_MAPPING/);
});
