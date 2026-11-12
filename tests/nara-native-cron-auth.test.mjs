import test from 'node:test';
import assert from 'node:assert/strict';
import {authenticatedSiteLearnCron} from '../lib/nara/site-cron-auth.mjs';

const secret='a-secret-much-longer-than-thirty-two-characters-2026';

test('Vercel canonical Bearer secret authenticates without HMAC',()=>{
  assert.equal(authenticatedSiteLearnCron('Bearer '+secret,secret),true);
});
test('missing or short cron secret fails closed',()=>{
  assert.equal(authenticatedSiteLearnCron('Bearer '+secret,undefined),false);
  assert.equal(authenticatedSiteLearnCron('Bearer '+'abc','abc'),false);
  assert.equal(authenticatedSiteLearnCron('Bearer ',secret),false);
});
test('malformed bearer, wrong secret, and appended bytes are rejected',()=>{
  assert.equal(authenticatedSiteLearnCron('Basic '+secret,secret),false);
  assert.equal(authenticatedSiteLearnCron('Bearer '+secret+'x',secret),false);
  assert.equal(authenticatedSiteLearnCron('Bearer '+secret.slice(0,-1)+'X',secret),false);
  assert.equal(authenticatedSiteLearnCron('bearer '+secret,secret),false);
});
