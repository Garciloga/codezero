import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {replay} from '../lib/detroid/engine.ts';
import {editorialHash} from '../lib/detroid/enterprise/versioning.ts';
import {corporateTeamService} from '../lib/detroid/enterprise/team-simulation.ts';

function fixture(){
 const scope={organizationId:'org-a',teamId:'team-1',assignmentId:'assignment-1'};
 const staff=new Map([['admin',{role:'admin',active:true,team:true}],['lead',{role:'learner',active:true,team:true}],
 ['analyst',{role:'learner',active:true,team:true}],['outsider',{role:'learner',active:true,team:true}],
 ['otheradmin',{role:'admin',active:true,team:true}]]);
 const access={async loadAccessSnapshot(userId,organizationId){const x=staff.get(userId);return {
   profile:x?{id:userId,status:x.active?'active':'disabled'}:null,organization:{id:organizationId,active:true},
   membership:organizationId===scope.organizationId&&x?{organizationId,userId,role:x.role,active:x.active}:null,
   laboratoryGrants:[],
 };}};
 let wrongOrg=false,wrongTeam=false;
 const roster={async member(userId,orgId,teamId){const s=staff.get(userId);if(!s)return null;return {
   userId,organizationId:wrongOrg?'org-b':scope.organizationId,teamId:wrongTeam?'team-2':scope.teamId,
   profileActive:s.active,organizationActive:true,membershipActive:s.active,teamActive:true,teamMemberActive:s.team,
 };}};
 const scenario=structuredClone(FIRST_CHAPTER);scenario.id='corp_case';
 const content={organizationId:scope.organizationId,teamId:scope.teamId,id:'corp_case',version:1,
   scenario,template:{id:'approved',version:1,approved:true},state:'draft',
   actors:[{id:'lead',fictionalRole:'Responsable ficticio',goal:'Coordinar solución'},
     {id:'analyst',fictionalRole:'Analista ficticio',goal:'Investigar hechos'}],
   constraints:[],rubrics:[{id:'r',criterion:'Revisión',evidenceToReview:'Explicar razón',requiresHumanReview:true}],
   bindings:{nodeActors:{request:['lead'],findings:['analyst'],coordination:['lead'],commitment:['analyst'],review:['lead']},choiceConstraints:{}},
   syntheticAttestation:{claimedBy:'admin',verified:false,humanReviewRequired:true},
 };
 const published={version:1,state:'published',content,contentHash:editorialHash(content),createdBy:'admin',lastEditedBy:'admin',
   review:{reviewerId:'reviewer',decision:'approve',rationale:'Revisión humana',privacyReviewed:true,at:'2026-10-27T10:00:00.000Z'},
   publishedAt:'2026-10-27T10:00:00.000Z',archivedAt:null};
 const scenarioSource={async version(_scope,id,version){return id==='corp_case'&&version===1?structuredClone(published):null;}};
 const rows=new Map(),queues=new Map();const key=s=>s.organizationId+':'+s.teamId+':'+s.assignmentId;
 const repository={
  async read(s){return structuredClone(rows.get(key(s))??null);},
  async transaction(s,work){const k=key(s),previous=queues.get(k)??Promise.resolve();let unlock;
   const gate=new Promise(resolve=>unlock=resolve);queues.set(k,previous.then(()=>gate));await previous;
   try{const original=structuredClone(rows.get(k)??null),result=await work(original);
    assert.equal(result.next.organizationId,s.organizationId);assert.equal(result.next.teamId,s.teamId);
    assert.equal(result.next.assignmentId,s.assignmentId);
    rows.set(k,structuredClone(result.next));return structuredClone(result.result);
   }finally{unlock();}
  },
 };
 const service=corporateTeamService({access,roster,scenarios:scenarioSource,repository,clock:()=> '2026-10-27T10:00:00.000Z'});
 const seats=[{userId:'lead',fictionalActorId:'lead'},{userId:'analyst',fictionalActorId:'analyst'}];
 let seq=0;const req=(expectedRevision,id)=>({requestId:id??'t'+(++seq),expectedRevision});
 const command=(node,choice,requestId)=>({requestId,node,choice,reason:'Evalué los hechos y las alternativas disponibles.',confidence:80,assistance:'independent'});
 const create=()=>service.create('admin',scope,req(0),'corp_case',1,seats);
 const start=async()=>{const created=await create();const activated=await service.activate('admin',scope,req(created.revision));return activated;};
 return {scope,staff,access,roster,scenarios:scenarioSource,published,scenario,service,repository,seats,req,command,create,start,rows,key,
  setWrongOrg:x=>wrongOrg=x,setWrongTeam:x=>wrongTeam=x};
}
test('assignment creates pending then activates only published version with live team seats',async()=>{
 const f=fixture();let r=await f.create();assert.equal(r.status,'pending');assert.equal(r.revision,1);
 await assert.rejects(f.service.submit('lead',f.scope,f.req(1),f.command('request','investigate','t1')),/INVALID_TEAM_TRANSITION/);
 r=await f.service.activate('admin',f.scope,f.req(1));assert.equal(r.status,'active');assert.equal(r.node,'request');
 assert.equal((await f.repository.read(f.scope)).audit.length,2);
});
test('each role controls its node, shared state replays through the existing engine',async()=>{
 const f=fixture();await f.start();
 let r=await f.service.submit('lead',f.scope,f.req(2,'d1'),f.command('request','investigate','d1'));
 assert.equal(r.node,'findings');assert.equal(r.decisions,1);
 await assert.rejects(f.service.submit('lead',f.scope,f.req(3,'d2'),f.command('findings','ask','d2')),/TEAM_ROLE_NOT_ALLOWED/);
 r=await f.service.submit('analyst',f.scope,f.req(3,'d3'),f.command('findings','ask','d3'));
 assert.equal(r.node,'coordination');
 const record=await f.repository.read(f.scope);
 assert.equal(replay(f.scenario,record.decisions.map(d=>d.command)).node,'coordination');
 assert.deepEqual(record.decisions.map(x=>x.userId),['lead','analyst']);
});
test('contribution ledger is attributed, shows deltas, and does not reveal private reasons',async()=>{
 const f=fixture();await f.start();
 await f.service.submit('lead',f.scope,f.req(2,'d1'),f.command('request','investigate','d1'));
 await f.service.submit('analyst',f.scope,f.req(3,'d2'),f.command('findings','ask','d2'));
 const contributions=await f.service.contributions('admin',f.scope);
 assert.equal(contributions.length,2);assert.equal(contributions[0].userId,'lead');
 assert.equal(contributions[1].userId,'analyst');assert.equal(contributions[0].metricChanges.capacity,-5);
 assert.ok(!JSON.stringify(contributions).includes('Evalué los hechos'));
 await assert.rejects(f.service.contributions('lead',f.scope),/NOT_FOUND/);
 const view=await f.service.view('lead',f.scope);
 assert.equal(view.node,'coordination');assert.equal(view.ownActorId,'lead');
 for(const value of ['userId','reason','later','pending'])assert.ok(!JSON.stringify(view).includes('"'+value+'"'));
});
test('two participants racing on one revision cannot both commit',async()=>{
 const f=fixture();await f.start();
 const same=f.req(2,'parallel1'),other=f.req(2,'parallel2');
 const choices=[f.service.submit('lead',f.scope,same,f.command('request','investigate','parallel1')),
 f.service.submit('lead',f.scope,other,f.command('request','promise','parallel2'))];
 const all=await Promise.allSettled(choices);
 assert.equal(all.filter(x=>x.status==='fulfilled').length,1);
 assert.match(String(all.find(x=>x.status==='rejected').reason),/REVISION_CONFLICT/);
 assert.equal((await f.repository.read(f.scope)).decisions.length,1);
});
test('identical retry is idempotent, conflicting request reuse fails',async()=>{
 const f=fixture();await f.start();const r=f.req(2,'repeated');const c=f.command('request','investigate','repeated');
 const one=await f.service.submit('lead',f.scope,r,c),two=await f.service.submit('lead',f.scope,r,structuredClone(c));
 assert.deepEqual(one,two);assert.equal((await f.repository.read(f.scope)).audit.length,3);
 await assert.rejects(f.service.submit('lead',f.scope,r,{...c,choice:'promise'}),/IDEMPOTENCY_CONFLICT/);
});
test('revoked membership blocks retries, view and new decisions',async()=>{
 const f=fixture();await f.start();const r=f.req(2,'repeated'),c=f.command('request','investigate','repeated');
 await f.service.submit('lead',f.scope,r,c);f.staff.get('lead').active=false;
 await assert.rejects(f.service.submit('lead',f.scope,r,c),/NOT_FOUND/);
 await assert.rejects(f.service.view('lead',f.scope),/NOT_FOUND/);
});
test('cross-company and wrong-team requests fail before record visibility',async()=>{
 const f=fixture();await f.start();
 const cross={...f.scope,organizationId:'org-b'},team={...f.scope,teamId:'team-2'};
 await assert.rejects(f.service.view('lead',cross),/NOT_FOUND/);
 await assert.rejects(f.service.view('lead',team),/NOT_FOUND/);
 await assert.rejects(f.service.submit('lead',cross,f.req(2,'x1'),f.command('request','investigate','x1')),/NOT_FOUND/);
 await assert.rejects(f.service.submit('outsider',f.scope,f.req(2,'x2'),f.command('request','investigate','x2')),/NOT_FOUND/);
 assert.equal((await f.repository.read(f.scope)).decisions.length,0);
});
test('inactive participants prevent creating or activating assignments',async()=>{
 const f=fixture();f.staff.get('analyst').team=false;
 await assert.rejects(f.create(),/NOT_FOUND/);assert.equal(await f.repository.read(f.scope),null);
 f.staff.get('analyst').team=true;await f.create();f.staff.get('analyst').active=false;
 await assert.rejects(f.service.activate('admin',f.scope,f.req(1)),/NOT_FOUND/);
 assert.equal((await f.repository.read(f.scope)).status,'pending');
});
test('rejects unpublished, retracted or altered scenario versions',async()=>{
 const f=fixture();f.published.state='in_review';
 await assert.rejects(f.create(),/SCENARIO_UNAVAILABLE/);f.published.state='published';
 f.published.content.scenario.nodes[0].title='Alteración';
 await assert.rejects(f.create(),/SCENARIO_UNAVAILABLE/);
});
test('cannot add unknown fictional roles or duplicate participants',async()=>{
 const f=fixture();
 await assert.rejects(f.service.create('admin',f.scope,f.req(0),'corp_case',1,[...f.seats,f.seats[0]]),/INVALID_TEAM_SEATS/);
 await assert.rejects(f.service.create('admin',f.scope,f.req(0),'corp_case',1,[f.seats[0],{userId:'analyst',fictionalActorId:'no_role'}]),/INVALID_TEAM_SEATS/);
 assert.equal(await f.repository.read(f.scope),null);
});
test('closed assignment cannot take more decisions and closure requires terminal state',async()=>{
 const f=fixture();await f.start();
 await assert.rejects(f.service.close('admin',f.scope,f.req(2)),/TEAM_ATTEMPT_INCOMPLETE/);
 let rev=2;
 for(const [user,node,choice] of [['lead','request','investigate'],['analyst','findings','ask'],['lead','coordination','scope'],['analyst','commitment','check'],['lead','review','recover']]){
  const id='step'+rev;const receipt=await f.service.submit(user,f.scope,f.req(rev,id),f.command(node,choice,id));rev=receipt.revision;
 }
 const closed=await f.service.close('admin',f.scope,f.req(rev));assert.equal(closed.status,'closed');assert.equal(closed.finished,true);
 await assert.rejects(f.service.submit('lead',f.scope,f.req(rev+1,'late'),f.command('close','none','late')),/INVALID_TEAM_TRANSITION/);
});
test('archived published versions may complete existing assignment; new assignments cannot start',async()=>{
 const f=fixture();await f.start();f.published.state='archived';
 assert.equal((await f.service.view('lead',f.scope)).node,'request');
 const next={...f.scope,assignmentId:'assignment-2'};
 await assert.rejects(f.service.create('admin',next,f.req(0),'corp_case',1,f.seats),/SCENARIO_UNAVAILABLE/);
});
test('read adapter returning a different tenant is treated as corrupt',async()=>{
 const f=fixture();await f.start();
 const row=f.rows.get(f.key(f.scope));row.organizationId='org-b';
 await assert.rejects(f.service.view('admin',f.scope),/TEAM_STORE_CORRUPT/);
});

test('revoked team role after assignment blocks a previously active participant',async()=>{
 const f=fixture();await f.start();f.staff.get('lead').team=false;
 await assert.rejects(f.service.view('lead',f.scope),/NOT_FOUND/);
 await assert.rejects(f.service.submit('lead',f.scope,f.req(2,'revoked'),f.command('request','investigate','revoked')),/NOT_FOUND/);
});
test('scenario content changes after assignment stop subsequent decisions',async()=>{
 const f=fixture();await f.start();f.published.content.scenario.nodes[0].title='Mutated snapshot';
 await assert.rejects(f.service.submit('lead',f.scope,f.req(2,'changed'),f.command('request','investigate','changed')),/SCENARIO_UNAVAILABLE/);
 assert.equal((await f.repository.read(f.scope)).audit.length,2);
});
test('untrusted extra command fields are not persisted and inactive role sees no selectable choices',async()=>{
 const f=fixture();await f.start();
 const inactive=await f.service.view('analyst',f.scope);assert.deepEqual(inactive.choices,[]);
 const id='scrubbed',command={...f.command('request','investigate',id),secretExternalRecord:'PRIVATE'};
 await f.service.submit('lead',f.scope,f.req(2,id),command);
 const row=await f.repository.read(f.scope);
 assert.equal(row.decisions[0].command.secretExternalRecord,undefined);
 const next=await f.service.view('analyst',f.scope);assert.ok(next.choices.length>0);
});

test('pending team view does not expose decision choices before activation',async()=>{
 const f=fixture();await f.create();
 const pending=await f.service.view('lead',f.scope);
 assert.equal(pending.status,'pending');assert.deepEqual(pending.choices,[]);
 const opened=await f.service.activate('admin',f.scope,f.req(1));
 assert.equal(opened.status,'active');
 const active=await f.service.view('lead',f.scope);
 assert.ok(active.choices.length>0);
});
test('closed team view does not expose decision choices to former participants',async()=>{
 const f=fixture();await f.start();let rev=2;
 for(const [user,node,choice] of [['lead','request','investigate'],['analyst','findings','ask'],['lead','coordination','scope'],['analyst','commitment','check'],['lead','review','recover']]){
   const reqId='closepath'+rev;
   const receipt=await f.service.submit(user,f.scope,f.req(rev,reqId),f.command(node,choice,reqId));
   rev=receipt.revision;
 }
 await f.service.close('admin',f.scope,f.req(rev));
 const closed=await f.service.view('lead',f.scope);
 assert.equal(closed.status,'closed');assert.equal(closed.finished,true);assert.deepEqual(closed.choices,[]);
});

test('participant whose membership is revoked while team data is loading cannot see the view',async()=>{
 const f=fixture();await f.start();
 const read=f.repository.read.bind(f.repository);
 f.repository.read=async scope=>{const result=await read(scope);f.staff.get('lead').team=false;return result;};
 await assert.rejects(f.service.view('lead',f.scope),/NOT_FOUND/);
});
test('admin whose membership is revoked while team data is loading cannot read other seats',async()=>{
 const f=fixture();await f.start();
 const read=f.repository.read.bind(f.repository);
 f.repository.read=async scope=>{const result=await read(scope);f.staff.get('admin').active=false;return result;};
 await assert.rejects(f.service.view('admin',f.scope),/NOT_FOUND/);
});
test('revocation at the final read permission check prevents disclosing contribution history',async()=>{
 const f=fixture();await f.start();
 const id='audit_recheck';
 await f.service.submit('lead',f.scope,f.req(2,id),f.command('request','investigate',id));
 let calls=0;const snapshot=f.access.loadAccessSnapshot.bind(f.access);
 f.access.loadAccessSnapshot=async(userId,organizationId)=>{
   if(userId==='admin'&&++calls===4)f.staff.get('admin').active=false;
   return snapshot(userId,organizationId);
 };
 await assert.rejects(f.service.contributions('admin',f.scope),/NOT_FOUND/);
});

test('participant revoked while scenario version loads cannot commit team decision',async()=>{
 const f=fixture();await f.start();
 const lookup=f.scenarios.version.bind(f.scenarios);
 f.scenarios.version=async (...args)=>{
  const published=await lookup(...args);
  f.staff.get('lead').team=false;
  return published;
 };
 const id='revocation_during_scenario';
 await assert.rejects(f.service.submit('lead',f.scope,f.req(2,id),f.command('request','investigate',id)),/NOT_FOUND/);
 const row=await f.repository.read(f.scope);
 assert.equal(row.revision,2);
 assert.equal(row.decisions.length,0);
 assert.equal(row.audit.length,2);
});
test('revocation of earlier participant during later seat lookup rolls back assignment',async()=>{
 const f=fixture();
 const lookup=f.roster.member.bind(f.roster);
 f.roster.member=async (actor,org,team)=>{
  const member=await lookup(actor,org,team);
  if(actor==='analyst')f.staff.get('lead').team=false;
  return member;
 };
 await assert.rejects(f.create(),/NOT_FOUND/);
 assert.equal(await f.repository.read(f.scope),null);
});

test('team assignment cannot deadlock on an unassigned later decision node',async()=>{
 const f=fixture();
 delete f.published.content.bindings.nodeActors.findings;
 f.published.contentHash=editorialHash(f.published.content);
 await assert.rejects(f.create(),/UNASSIGNED_TEAM_NODE/);
 assert.equal(await f.repository.read(f.scope),null);
});
test('alternative scenario branch must also have a decision-maker',async()=>{
 const f=fixture();
 delete f.published.content.bindings.nodeActors.coordination;
 f.published.contentHash=editorialHash(f.published.content);
 await assert.rejects(f.create(),/UNASSIGNED_TEAM_NODE/);
 assert.equal(await f.repository.read(f.scope),null);
});
