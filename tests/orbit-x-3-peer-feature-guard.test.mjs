import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('peer endorsements cannot activate before a separate approved integration',()=>{
 const flag=read('lib/orbit-peer-feature.ts');
 assert.match(flag,/ORBIT_PEER_ENDORSEMENTS_ENABLED === 'true'/);
 for(const page of ['app/inicio/orbit-home.tsx','app/inicio/orbit-team-home.tsx','app/teams/[organizationId]/endorsements/page.tsx','app/api/teams/endorsements/route.ts']) {
  assert.match(read(page),/orbitPeerEndorsementsEnabled\(\)/,page);
 }
 assert.match(read('app/api/teams/endorsements/route.ts'),/status:404/);
});
test('snooze reminders refuse cross-account replays',()=>{
 const file=read('mobile/android/app/src/main/java/com/garciloga/android/StudyReminderReceiver.kt');
 assert.match(file,/kind == "snooze" && \(dataForReply == null \|\| intent\.getStringExtra\("accountId"\) != dataForReply\.optString\("accountId"\)\)/);
});
