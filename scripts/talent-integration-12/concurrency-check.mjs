// Two PostgreSQL 17 sessions, all Talent schemas, local network-isolated container.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {integratedFixture,users,ORG_A,uuid} from '../../tests/fixtures/talent-integrated.mjs';
import {prepareOffer} from '../../tests/fixtures/talent-integrated-offer.mjs';
const env={...process.env};for(const k of ['DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH'])delete env[k];
const name='talent12-concurrency-'+process.pid,args=['--host=unix:///var/run/docker.sock'];
const psql=['exec','-i',name,'psql','-U','postgres','-X','-qAt','-v','ON_ERROR_STOP=1'];
const docker=(a,input)=>{const r=spawnSync('docker',[...args,...a],{env,input,encoding:'utf8',maxBuffer:8e6});if(r.status!==0)throw Error(r.stderr||String(r.error));return r.stdout.trim();};
const literal=v=>v==null?'NULL':typeof v==='number'?String(v):typeof v==='boolean'?(v?'true':'false'):"'"+(typeof v==='object'?JSON.stringify(v):String(v)).replaceAll("'","''")+"'";
const bind=(sql,values=[])=>sql.replace(/\$(\d+)/g,(_,n)=>literal(values[Number(n)-1]));
let connection,waiting,buffer='',stderr='';
function send(sql){return new Promise((resolve,reject)=>{const marker='DONE_'+crypto.randomUUID();waiting={marker,resolve,reject};connection.stdin.write(sql+';\n\\echo '+marker+'\n');});}
function session(sql,onLocked){return new Promise(resolve=>{let stdout='',error='';const p=spawn('docker',[...args,...psql],{env});p.stdout.on('data',b=>{stdout+=b;if(stdout.includes('LOCKED')&&onLocked){const start=onLocked;onLocked=null;start();}});p.stderr.on('data',b=>error+=b);p.on('close',code=>resolve({code,stdout,error}));p.stdin.end(sql);});}
const checks=[];let f;
try{
 docker(['run','--rm','-d','--name',name,'--network','none','--label','com.garciloga.qa=talent12','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine@sha256:266d3c257594e195b309ae9d1805e54c788f1d7b375f56bf6c367aac6c917e7b']);
 for(let i=0;i<60;i++){try{docker(['exec',name,'pg_isready','-U','postgres']);break;}catch{if(i===59)throw Error('POSTGRES_NOT_READY');await new Promise(r=>setTimeout(r,500));}}
 connection=spawn('docker',[...args,...psql],{env});connection.stdout.on('data',b=>{buffer+=b;const w=waiting;if(w&&buffer.includes(w.marker)){const result=buffer.slice(0,buffer.indexOf(w.marker)).trim();buffer=buffer.slice(buffer.indexOf(w.marker)+w.marker.length).trim();waiting=null;w.resolve(result);}});connection.stderr.on('data',b=>stderr+=b);connection.on('close',code=>{waiting?.reject(Error('psql '+code+': '+stderr));waiting=null;});
 const db={exec:sql=>send(sql),query:async(sql,values)=>{const text=bind(sql,values);if(/^\s*select\b/i.test(text)){const result=await send("select coalesce(json_agg(t),'[]') from ("+text+") t");return {rows:JSON.parse(result)};}await send(text);return {rows:[]};},close:async()=>{connection.stdin.end();}};
 f=await integratedFixture(db);await f.publish();const app=(await f.as(users.candidateA,'select talent_candidate_apply_v1($1,$2,$3) id',[ORG_A,uuid(121),f.vacancy])).rows[0].id;
 const auth=`select set_config('request.jwt.claim.sub','${users.recruiterA}',false);set role authenticated;`;
 async function race(first,second){let launch;const started=new Promise(r=>launch=r);let b;const a=session(first,()=>{b=session(second);launch();});await started;return Promise.all([a,b]);}
 const [a,b]=await race(`begin;${auth}select talent_move_application_v1('${app}',1,'screening','${crypto.randomUUID()}');select 'LOCKED';select pg_sleep(0.4);commit;`,`begin;${auth}select talent_move_application_v1('${app}',1,'interview','${crypto.randomUUID()}');commit;`);
 assert.equal(a.code,0,a.error);assert.notEqual(b.code,0);assert.match(b.error,/TALENT_VERSION_CONFLICT/);checks.push('two sessions: stale CAS loses after row lock');
 // Restore a fresh app for the same composed acceptance/finance bridge.
 await db.exec(`delete from talent_pipeline_events where application_id='${app}';delete from talent_applications where id='${app}';`);
 const app2=(await f.as(users.candidateA,'select talent_candidate_apply_v1($1,$2,$3) id',[ORG_A,uuid(121),f.vacancy])).rows[0].id;
 const {offer,project,terms}=await prepareOffer(f,app2);const o=(await db.query('select * from talent_offers where id=$1',[offer])).rows[0];
 await f.rpc('talent07_offer_command',ORG_A,users.candidateA,{offerId:offer,applicationId:app2,action:'accept',expectedVersion:o.version,termsVersion:o.terms_version,requestId:crypto.randomUUID(),reason:'QA accept'});
 const event=(await db.query('select id from talent07_accepted_outbox where offer_id=$1',[offer])).rows[0].id;
 const command={eventId:event,projectId:project,projectVersion:1,startDate:terms.start_date,evidence:'Confirmed start concurrency QA',requestId:crypto.randomUUID()};
 const call=c=>`select talent12_confirm_hire('${ORG_A}','${users.ownerA}',${literal(c)}::jsonb);`;
 const [h1,h2]=await race(`begin;set role service_role;${call(command)}select 'LOCKED';select pg_sleep(0.4);commit;`,`begin;set role service_role;${call({...command,requestId:crypto.randomUUID()})}commit;`);
 assert.equal(h1.code,0,h1.error);assert.equal(h2.code,0,h2.error);assert.match(h2.stdout,/"replay": true/);
 assert.equal((await db.query('select count(*)::int n from talent_placements')).rows[0].n,1);assert.equal((await db.query('select count(*)::int n from talent12_hire_inbox')).rows[0].n,1);checks.push('two sessions: accepted outbox consumed once, second caller replays');
 const consent=(granted)=>`insert into talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values('${ORG_A}','${uuid(121)}','assessments',${granted},'qa','${users.candidateA}');`;
 const [c1,c2]=await race(`begin;set role service_role;${consent(true)}select 'LOCKED';select pg_sleep(0.4);commit;`,`begin;set role service_role;${consent(false)}commit;`);
 assert.equal(c1.code,0,c1.error);assert.equal(c2.code,0,c2.error);assert.equal((await db.query("select granted from talent_consent_state where candidate_id=$1 and purpose='assessments'",[uuid(121)])).rows[0].granted,false);checks.push('two sessions: consent orders after candidate lock; later withdrawal wins');
 mkdirSync('reports/talent-integration-12/concurrency',{recursive:true});writeFileSync('reports/talent-integration-12/concurrency/results.json',JSON.stringify({status:'PASS',certified:false,scope:'local-postgresql17-all-schemas',checks},null,2)+'\n');console.log('PASS '+checks.join('; '));
}finally{connection?.stdin.end();try{docker(['rm','-f',name]);}catch{}}
