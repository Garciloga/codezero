import test from 'node:test';import assert from 'node:assert/strict';import {runRouteHealth} from '../lib/qa-master/route-health.mjs';
test('broad HTTP inventory refuses production before reading routes or sessions',async()=>{
 let touched=false;await assert.rejects(runRouteHealth({target:{origin:'https://garciloga.com'},person:()=>{touched=true;}}),/QA_ROUTE_HEALTH_HOST_REQUIRED/);assert.equal(touched,false);
});
