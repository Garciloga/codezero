import test from 'node:test';
import assert from 'node:assert/strict';
import {SEALED_METRIC_KEYS,validSealedCorporateReport} from './sealed-report-presentation.ts';
export function sealedFixture(){return {contract:'detroid.enterprise.analytics/v1',organizationId:'org_test',cohortMonth:'2026-09',basis:'sealed_monthly_creation_cohort',privacy:{threshold:5,percentageGranularity:10,breakdowns:'disabled'},metrics:Object.fromEntries(SEALED_METRIC_KEYS.map(key=>[key,{status:'released',percent:50}])),trends:Object.fromEntries(SEALED_METRIC_KEYS.map(key=>[key,'flat']))};}
test('sealed presentation accepts the existing coarse contract without reconstructing any denominator',()=>{
 assert.equal(validSealedCorporateReport(sealedFixture()),true);
 const hidden=sealedFixture();hidden.metrics.humanReview={status:'suppressed',percent:null};hidden.trends.humanReview='suppressed';assert.equal(validSealedCorporateReport(hidden),true);
});
test('extra raw counts, identifiers, decisions and nested metadata fail closed',()=>{
 for(const change of [x=>x.rawParticipants=[],x=>x.metrics.humanReview.denominator=20,x=>x.privacy.teamId='secret',x=>x.metrics.extra={status:'released',percent:50},x=>x.trends.userId='secret']){const fixture=sealedFixture();change(fixture);assert.equal(validSealedCorporateReport(fixture),false);}
});
test('suppressed values cannot retain a percentage or disclose a trend',()=>{
 const x=sealedFixture();x.metrics.humanReview={status:'suppressed',percent:50};assert.equal(validSealedCorporateReport(x),false);
 x.metrics.humanReview.percent=null;assert.equal(validSealedCorporateReport(x),false);x.trends.humanReview='suppressed';assert.equal(validSealedCorporateReport(x),true);
});
test('wrong privacy policy, endpoints and false precision never render',()=>{
 for(const percent of [0,100,NaN,Infinity,45,-10]){const x=sealedFixture();x.metrics.decisionParticipation.percent=percent;assert.equal(validSealedCorporateReport(x),false);}
 for(const change of [x=>x.privacy.threshold=3,x=>x.privacy.percentageGranularity=1,x=>x.privacy.breakdowns='enabled',x=>x.basis='live',x=>x.cohortMonth='2026-13']){const x=sealedFixture();change(x);assert.equal(validSealedCorporateReport(x),false);}
});
test('malformed data and accessor properties do not throw or execute private getters',()=>{
 for(const value of [null,{},[],{...sealedFixture(),metrics:null}])assert.doesNotThrow(()=>assert.equal(validSealedCorporateReport(value),false));
 let called=false;const x=sealedFixture();Object.defineProperty(x,'organizationId',{enumerable:true,get(){called=true;throw Error('private');}});assert.equal(validSealedCorporateReport(x),false);assert.equal(called,false);
});
