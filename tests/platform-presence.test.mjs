import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validPresencePing,formatPresenceTime} from '../lib/platform-presence.ts';
const good={session:'12345678-1234-4123-8123-123456789012',connected:true,active:true};
test('bounded presence never accepts identity, client time or typed data',()=>{
 assert.equal(validPresencePing(good),true);
 for(const bad of [
  {...good,userId:'other'}, {...good,path:'/private'},
  {...good,connected:false}, {...good,active:1},
  {...good,session:'not-a-uuid'},{...good,typed:'secret'},null,
 ])assert.equal(validPresencePing(bad),false);
 assert.equal(validPresencePing({...good,connected:false,active:false}),true);
});
test('presence times are bounded to nonnegative minutes',()=>{
 assert.equal(formatPresenceTime(0),'0 min');
 assert.equal(formatPresenceTime(3601),'1 h 00 min');
 assert.equal(formatPresenceTime(3660),'1 h 01 min');
 assert.equal(formatPresenceTime(-100),'0 min');
});
