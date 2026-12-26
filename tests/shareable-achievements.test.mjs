import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shareableAchievements,publicAchievementUrl,linkedInAchievementUrl} from '../lib/shareable-achievements.ts';
const id='123e4567-e89b-42d3-a456-426614174000',pub='123e4567-e89b-42d3-a456-426614174001';
const cert={id,title:'Certificado de aprendizaje',issued_at:'2026-10-31T00:00:00Z'};
test('private skill evidence is measured only at canonical independent threshold',()=>{
 const r=shareableAchievements([
  {key:'communication',name:'Comunicación',level:3,count:3},
  {key:'planning',name:'Planeación',level:4,count:2},
  {key:'technical',name:'Técnica',level:0,count:8}
 ],[],[]);
 assert.equal(r.status,'ready');assert.deepEqual(r.skills.map(x=>x.key),['communication']);
});
test('an issued certificate remains PRIVATE until its verified publication is active',()=>{
 const base=shareableAchievements([], [cert], []);
 assert.equal(base.publicCertificates,0);assert.equal(base.certificates[0].publicPath,null);
 const revoked=shareableAchievements([], [cert],[{certificate_id:id,public_id:pub,status:'revoked'}]);
 assert.equal(revoked.certificates[0].publicPath,null);
 const valid=shareableAchievements([], [cert],[{certificate_id:id,public_id:pub,status:'verified'}]);
 assert.equal(valid.publicCertificates,1);
 assert.equal(valid.certificates[0].publicPath,'/verify/'+pub);
});
test('public share URLs cannot come from arbitrary paths or unverified certificate IDs',()=>{
 assert.equal(publicAchievementUrl(null),null);
 assert.equal(publicAchievementUrl('/verify/not-uuid'),null);
 assert.equal(publicAchievementUrl('//external.test'),null);
 assert.equal(publicAchievementUrl('/verify/'+pub),'https://garciloga.com/verify/'+pub);
 assert.match(linkedInAchievementUrl('/verify/'+pub),/^https:\/\/www\.linkedin\.com\/sharing\/share-offsite\//);
 assert.equal(linkedInAchievementUrl('/portfolio'),null);
});
test('missing publications or certificate sources fail closed, not as zero accomplishments',()=>{
 assert.equal(shareableAchievements([],null,[]).status,'unavailable');
 assert.equal(shareableAchievements([],[],null).status,'unavailable');
 assert.equal(shareableAchievements(null,[],[]).status,'unavailable');
});
test('new gallery reads only session owner and invokes existing explicit consent flows',()=>{
 const page=readFileSync(new URL('../app/logros-compartibles/page.tsx',import.meta.url),'utf8');
 const client=readFileSync(new URL('../app/components/achievement-share-actions.tsx',import.meta.url),'utf8');
 assert.match(page,/accountNavigation\(\)/);
 assert.match(page,/eq\('user_id',account\.user\.id\)/);
 assert.match(page,/trainingPerson\(account\.user\.id,org\)/);
 assert.match(page,/certificate_publications/);
 assert.match(page,/publicAchievementUrl\(/);
 for(const url of ['/portfolio','/certificates','/skillproof'])assert.ok(page.includes(url));
 assert.match(client,/navigator\.clipboard\.writeText/);
 assert.match(client,/noopener noreferrer/);
 assert.doesNotMatch(page,/createAdminSupabase|service_role|\.insert\(|\.update\(|\.upsert\(/);
});
