import test from 'node:test';
import assert from 'node:assert/strict';
import {assertPgRaceResult, assertExpectedPgConflict} from '../lib/identity-access/isolated-postgres-runner.mjs';
const ok={status:'fulfilled',value:''};
const fail=(stderr)=>({status:'rejected',reason:{stderr}});
const conflict=fail('psql: ERROR:  INVITATION_UNAVAILABLE\nCONTEXT: function public.revoke_company_invitation');
const noLonger=fail('ERROR: NO_LONGER_PENDING\n');

test('accepts one successful revoke plus the genuine state-conflict from the loser',()=>{
  assert.equal(assertPgRaceResult([ok,conflict],['INVITATION_UNAVAILABLE']),true);
  assert.equal(assertPgRaceResult([conflict,ok],['INVITATION_UNAVAILABLE']),true);
});
test('accept/revoke race permits either expected state conflict, not a generic error',()=>{
  for(const c of [conflict,noLonger]) assert.equal(assertPgRaceResult([c,ok],['INVITATION_UNAVAILABLE','NO_LONGER_PENDING']),true);
});
test('rejects permission, missing function, network and timeout failures even with a winner',()=>{
  for(const stderr of ['ERROR: permission denied for table organization_invitations',
    'ERROR: function public.revoke_company_invitation does not exist',
    'psql: error: connection to server at 127.0.0.1 failed',
    'process exited due to timeout',
    'ERROR: PERMISSION_DENIED INVITATION_UNAVAILABLE']) {
    assert.throws(()=>assertPgRaceResult([ok,fail(stderr)],['INVITATION_UNAVAILABLE']),/PG_RACE_UNEXPECTED_FAILURE/);
  }
});
test('unexpected conflict sentinel cannot pass a narrower race contract',()=>{
  assert.throws(()=>assertPgRaceResult([ok,noLonger],['INVITATION_UNAVAILABLE']),/PG_RACE_UNEXPECTED_FAILURE/);
});
test('two successes, two failures, empty or missing results must fail',()=>{
  for(const results of [[ok,ok],[conflict,conflict],[ok],[conflict],[],[null,ok]])
    assert.throws(()=>assertPgRaceResult(results,['INVITATION_UNAVAILABLE']),/PG_RACE_(?:INVALID_INPUT|UNEXPECTED_OUTCOME)/);
});
test('input must specify an allowlist of exactly known PostgreSQL race conflicts',()=>{
  for(const codes of [[],['permission denied'],['UNEXPECTED'],null,'INVITATION_UNAVAILABLE'])
    assert.throws(()=>assertPgRaceResult([ok,conflict],codes),/PG_RACE_INVALID_INPUT/);
});
test('missing or malformed PostgreSQL stderr cannot be treated as a real conflict',()=>{
  for(const reason of [undefined,null,{}, {stdout:'ERROR: INVITATION_UNAVAILABLE'}, {stderr:'INVITATION_UNAVAILABLE'},
    {stderr:'ERROR: INVITATION_UNAVAILABLE_EXTRA'}])
    assert.throws(()=>assertPgRaceResult([ok,{status:'rejected',reason}],['INVITATION_UNAVAILABLE']),/PG_RACE_UNEXPECTED_FAILURE/);
});
test('errors returned to callers reveal no database exception details',()=>{
  const privateError=fail('ERROR: private credentials for tenant@example.test');
  assert.throws(()=>assertPgRaceResult([ok,privateError],['INVITATION_UNAVAILABLE']),error=>{
    assert.equal(error.message,'PG_RACE_UNEXPECTED_FAILURE');
    return !error.message.includes('tenant@example.test');
  });
});

test('expiry race rejects only the expected PostgreSQL invitation conflict',()=>{
  assert.equal(assertExpectedPgConflict(conflict,['INVITATION_UNAVAILABLE']),true);
  assert.throws(()=>assertExpectedPgConflict(fail('ERROR: connection refused'),['INVITATION_UNAVAILABLE']), /PG_RACE_UNEXPECTED_FAILURE/);
  assert.throws(()=>assertExpectedPgConflict(ok,['INVITATION_UNAVAILABLE']), /PG_RACE_UNEXPECTED_OUTCOME/);
});
