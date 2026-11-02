import {randomUUID,createHash} from 'node:crypto';
import {validateManifest} from './provision.mjs';

// This is the complete write surface for this suite. No cron, email sender,
// payment provider, billing endpoint or production host can be selected.
export const QA_WRITE_PATHS=Object.freeze([
 '/api/teams/one-on-ones','/api/teams/mentor-match','/api/teams/mentoring-sessions',
 '/api/teams/academy','/api/teams/academy/progress','/api/teams/enterprise-projects',
 '/api/growth/mobility-target','/api/teams/career-target','/api/growth-plan','/api/onboarding/milestone',
 '/api/notifications','/api/locale','/api/detroid','/api/prisma/conversation','/api/prisma/conversation/attempts'
 ,'/api/teams/training-campaigns','/api/teams/impact'
]);
export function assertQAWrite(target,path){
 const url=new URL(path,target.origin);
 if(url.origin!==target.origin||url.search||url.hash||!QA_WRITE_PATHS.includes(url.pathname))throw Error('WRITE_OUTSIDE_QA_SUITE');
 if(!new Set([
  'codezero-git-feat-nara-qa-master-modular-cert-bdf62b-codezerov1.vercel.app',
  // Immutable, individually verified QA deployment; do not follow moving aliases.
  'codezero-4o948e8kb-codezerov1.vercel.app'
 ]).has(target.hostname))throw Error('WRITE_OUTSIDE_QA_SUITE');
 return url.href;
}

/** Authenticated application HTTP -> real QA persistence -> UI readback.
 * Fixture seeds are explicit prerequisites, never counted as application writes.
 * Every deletion is restricted to freshly provisioned run IDs. */
export async function runStatefulJourneys({admin,fixture,person,target,visit,headers={}}){
 validateManifest(fixture);
 if(!admin||!fixture.roles.every(r=>r.email.endsWith('@example.invalid')))return [{module:'stateful-suite',status:'BLOCKED',reason:'QA_ADMIN_AND_FRESH_FIXTURE_REQUIRED'}];
 const results=[],cleanups=[];
 // Application mutations add audit rows with restrictive foreign keys. Remove only this run's tenant audit after its module rows.
 cleanups.push(async()=>{for(const organization of fixture.organizations){const r=await admin.from('organization_audit_log').delete().eq('organization_id',organization.id);if(r.error)throw Error('QA_AUDIT_CLEANUP_FAILED');}});
 const org=fixture.organizations.find(o=>o.code==='A').id;
 const identity=role=>fixture.roles.find(r=>r.role===role).id;
 const learner=identity('learner'),manager=identity('manager'),owner=identity('owner');
 const future=new Date(Date.now()+7*86400000).toISOString();
 const date=future.slice(0,10),label='Nara QA '+fixture.runId;
 const check=(condition,code)=>{if(!condition)throw Error(code);};
 async function db(query,code){const r=await query;if(r.error)throw Error(code);return r.data;}
 async function one(table,where){let q=admin.from(table).select('*');for(const [k,v] of Object.entries(where))q=q.eq(k,v);return db(q.single(),'PERSISTENCE_READ_FAILED');}
 function cleanup(table,where){cleanups.push(async()=>{
  let q=admin.from(table).delete();for(const [k,v] of Object.entries(where))q=q.eq(k,v);
  await db(q,'CLEANUP_DELETE_FAILED');let read=admin.from(table).select('*');for(const [k,v] of Object.entries(where))read=read.eq(k,v);
  check((await db(read,'CLEANUP_READ_FAILED')).length===0,'CLEANUP_ROWS_REMAIN');
 });}
 async function post(role,path,payload,json=false,expected=303){
  const response=await person(role).ctx.request.post(assertQAWrite(target,path),{
   headers:{...headers,Origin:target.origin},...(json?{data:payload}:{form:payload}),maxRedirects:0,timeout:30000
  });
  check(response.status()===expected,'HTTP_'+response.status());
  const location=response.headers().location;
  if(location){const next=new URL(location,target.origin);check(next.origin===target.origin,'FOREIGN_REDIRECT');check(!next.searchParams.has('error')&&!['failed','error'].includes(next.searchParams.get('result')),'APPLICATION_REJECTED_WRITE');}
  return response;
 }
 async function denied(role,path,payload){const r=await post(role,path,payload,false,403);return r;}
 async function run(module,fn){try{const details=await fn();results.push({module,status:'PASS',kind:'authenticated-http-persistence',...details});}
  catch(e){results.push({module,status:'FAIL',kind:'authenticated-http-persistence',reason:/^[A-Z_0-9]+$/.test(e?.message??'')?e.message:/strict mode violation/.test(e?.message??'')?'AMBIGUOUS_BROWSER_SELECTOR':/Timeout/.test(e?.message??'')?'BROWSER_TIMEOUT':'QA_STATEFUL_OPERATION_FAILED'});}}
 try{
  await run('organizaciones',async()=>{
   const payload={organization_id:org,user_id:learner,job_title:'QA Customer Success',career_target_title:'QA Team Lead'};
   await denied('outsider','/api/teams/career-target',payload);
   await post('manager','/api/teams/career-target',payload,false,409);
   const before=await one('organization_memberships',{organization_id:org,user_id:learner});check(before.job_title!==payload.job_title,'MANAGER_CHANGED_ADMINISTRATIVE_PROFILE');
   await post('owner','/api/teams/career-target',payload);
   const member=await one('organization_memberships',{organization_id:org,user_id:learner});check(member.job_title===payload.job_title&&member.career_target_title===payload.career_target_title,'TALENT_PROFILE_NOT_PERSISTED');
   return {operations:['owner-update-profile','persist','manager-administrative-write-denied','foreign-company-denied']};
  });
  await run('finanzas',async()=>{
   const r=await db(admin.rpc('nara_qa_finance_probe',{p_actor:owner,p_learner:learner,p_run_id:fixture.runId}),'QA_FINANCE_PROBE_FAILED');
   check(r.passed&&r.transaction==='rolled_back'&&r.idempotency&&r.audit&&r.learnerDenied,'QA_FINANCE_ROLLBACK_FAILED');
   return {kind:'deployed-database-transaction-rollback',operations:['create-ledger-entry','audit','idempotent-retry','learner-denied','rollback-no-residue'],pending:['finance-form-ui']};
  });
  await run('navegacion',async()=>{
   const actor=person('owner');await visit(actor,'/profile');
   const personal=actor.page.getByRole('link',{name:'Mi espacio',exact:true}).filter({visible:true}).first();
   await personal.click();await actor.page.waitForURL(u=>u.pathname==='/inicio');
   const key='garciloga.workspace.navigation.v1:'+owner+':'+org;
   check(await actor.page.evaluate(key=>localStorage.getItem(key),key)==='personal','WORKSPACE_SELECTION_NOT_SAVED');
   await actor.page.reload({waitUntil:'domcontentloaded'});
   check(await actor.page.evaluate(key=>localStorage.getItem(key),key)==='personal','WORKSPACE_SELECTION_NOT_PERSISTENT');
   return {kind:'browser-ui-persistence',operations:['switch-workspace','persist-local-preference','reload']};
  });
  await run('one-on-one',async()=>{
   cleanup('suite_one_on_ones',{organization_id:org});
   const payload={action:'propose',organization_id:org,other_id:learner,starts_at:future,agenda:label+' agenda profesional'};
   await denied('outsider','/api/teams/one-on-ones',payload);
   await post('manager','/api/teams/one-on-ones',payload);
   let meeting=await one('suite_one_on_ones',{organization_id:org,employee_id:learner});check(meeting.status==='proposed','MEETING_NOT_PROPOSED');
   const action=async(role,name,extra={})=>{await post(role,'/api/teams/one-on-ones',{organization_id:org,meeting_id:meeting.id,revision:String(meeting.revision),action:name,...extra});meeting=await one('suite_one_on_ones',{id:meeting.id,organization_id:org});};
   await action('learner','accept');check(meeting.status==='accepted','MEETING_NOT_ACCEPTED');
   await action('manager','set_agreements',{agreements:label+' acuerdos concretos de seguimiento'});
   await action('learner','complete');check(meeting.status==='completed','MEETING_NOT_COMPLETED');
   check((await visit(person('learner'),'/one-on-one')).status===200,'MEETING_UI_FAILED');
   return {operations:['propose','accept','agreements','complete','foreign-company-denied']};
  });
  await run('mentormatch',async()=>{
   cleanup('suite_mentor_preferences',{organization_id:org});
   const payload={organization_id:org,action:'save',topic:'communication',language:'es',consent:'yes'};
   await denied('outsider','/api/teams/mentor-match',payload);
   await post('learner','/api/teams/mentor-match',payload);
   let pref=await one('suite_mentor_preferences',{organization_id:org,user_id:learner});check(pref.open_to_mentor&&pref.topics.includes('communication'),'MENTOR_PREFERENCE_NOT_SAVED');
   await post('learner','/api/teams/mentor-match',{organization_id:org,action:'remove'});
   const left=await db(admin.from('suite_mentor_preferences').select('user_id').eq('organization_id',org).eq('user_id',learner),'MENTOR_READ_FAILED');check(left.length===0,'MENTOR_CONSENT_NOT_REMOVED');
   const pairId=randomUUID();cleanup('mentoring_pairs',{id:pairId,organization_id:org});cleanup('suite_mentoring_sessions',{pair_id:pairId,organization_id:org});
   await db(admin.from('mentoring_pairs').insert({id:pairId,organization_id:org,mentor_id:manager,mentee_id:learner,goal:label+' aprendizaje acompañado',proposed_by:manager,mentor_accepted_at:new Date().toISOString(),mentee_accepted_at:new Date().toISOString()}),'MENTOR_PAIR_FIXTURE_FAILED');
   const proposal={organization_id:org,pair_id:pairId,action:'propose',scheduled_at:future.slice(0,16),agenda:label+' agenda de mentoría'};
   await denied('outsider','/api/teams/mentoring-sessions',proposal);await post('manager','/api/teams/mentoring-sessions',proposal);
   let meeting=await one('suite_mentoring_sessions',{organization_id:org,pair_id:pairId});
   const change=async(role,action,extra={})=>{await post(role,'/api/teams/mentoring-sessions',{organization_id:org,pair_id:pairId,session_id:meeting.id,revision:String(meeting.revision),action,...extra});meeting=await one('suite_mentoring_sessions',{id:meeting.id,organization_id:org});};
   await change('learner','accept');check(meeting.state==='accepted','MENTOR_SESSION_NOT_ACCEPTED');
   await change('manager','summarize',{summary:label+' resumen de acuerdos y aprendizaje'});
   await change('learner','complete');check(meeting.state==='completed','MENTOR_SESSION_NOT_COMPLETED');
   return {operations:['consent','persist','withdraw','seeded-consenting-pair','propose-session','accept','summarize','complete','foreign-company-denied']};
  });
  await run('academia',async()=>{
   cleanup('organization_academies',{organization_id:org});cleanup('organization_academy_items',{organization_id:org});cleanup('suite_academy_read_progress',{organization_id:org});
   const payload={organization_id:org,title:label+' academia',welcome:label+' bienvenida a nuestra academia privada',published:'1',items:'# Lectura QA\n- nota: '+label+' lectura | Contenido ficticio para comprobar lectura y permisos de academia.'};
   await denied('outsider','/api/teams/academy',payload);
   await post('owner','/api/teams/academy',payload);
   const academy=await one('organization_academies',{organization_id:org});check(academy.published,'ACADEMY_NOT_PUBLISHED');
   const item=await one('organization_academy_items',{organization_id:org});
   const mark={organization_id:org,item_id:item.id,action:'mark'};
   await denied('outsider','/api/teams/academy/progress',mark);
   await post('learner','/api/teams/academy/progress',mark);await post('learner','/api/teams/academy/progress',mark);
   const rows=await db(admin.from('suite_academy_read_progress').select('*').eq('organization_id',org).eq('user_id',learner),'ACADEMY_PROGRESS_READ_FAILED');check(rows.length===1,'ACADEMY_DUPLICATE_PROGRESS');
   await post('learner','/api/teams/academy/progress',{...mark,action:'unmark'});
   check((await db(admin.from('suite_academy_read_progress').select('*').eq('organization_id',org),'ACADEMY_PROGRESS_READ_FAILED')).length===0,'ACADEMY_UNMARK_FAILED');
   return {operations:['publish','read-mark','idempotency','unmark','foreign-company-denied']};
  });
  await run('projectproof',async()=>{
   cleanup('suite_enterprise_projects',{organization_id:org});
   const payload={organization_id:org,action:'create',target:learner,title:label+' proyecto',brief:label+' entrega ficticia con revisión explícita',due:date};
   await denied('outsider','/api/teams/enterprise-projects',payload);await post('manager','/api/teams/enterprise-projects',payload);
   let project=await one('suite_enterprise_projects',{organization_id:org,assigned_to:learner});check(project.state==='assigned','PROJECT_NOT_ASSIGNED');
   const change=async(role,action,extra)=>{await post(role,'/api/teams/enterprise-projects',{organization_id:org,project_id:project.id,revision:String(project.revision),action,...extra});project=await one('suite_enterprise_projects',{id:project.id,organization_id:org});};
   await change('learner','submit',{evidence:label+' evidencia ficticia presentada por su autor'});check(project.state==='submitted','PROJECT_NOT_SUBMITTED');
   await change('manager','changes_requested',{review_note:label+' añade los resultados observados'});check(project.state==='changes_requested','PROJECT_CHANGES_NOT_RECORDED');
   await change('learner','submit',{evidence:label+' evidencia ficticia corregida con resultados'});
   await change('manager','approve',{review_note:label+' revisión QA satisfactoria'});check(project.state==='approved','PROJECT_NOT_APPROVED');
   return {operations:['assign','submit','request-changes','resubmit','approve','foreign-company-denied']};
  });
  await run('growthplan',async()=>{
   cleanup('learning_practice_submissions',{user_id:learner,organization_id:org});cleanup('learning_assignments',{organization_id:org,user_id:learner});cleanup('learning_development_plans',{organization_id:org,user_id:learner});
   const catalogs=await db(admin.from('learning_activity_catalog').select('*').eq('active',true).eq('kind','deliverable').contains('competencies',['communication']).limit(1),'PLAN_CATALOG_FAILED');
   const activity=catalogs[0];check(activity,'PLAN_ACTIVITY_REQUIRED');
   const profiles=await db(admin.from('learning_job_profiles').select('*').order('version',{ascending:false}),'PLAN_PROFILE_FAILED');
   const profile=profiles.find(p=>p.expected.communication>1);check(profile,'PLAN_JOB_PROFILE_REQUIRED');
   await db(admin.from('organization_memberships').update({learning_position_key:profile.position_key}).eq('organization_id',org).eq('user_id',learner),'PLAN_POSITION_FAILED');
   // Explicit synthetic reviewed prerequisites belong only to this disposable QA learner.
   for(let i=0;i<3;i++){
    const submission=randomUUID();await db(admin.from('learning_practice_submissions').insert({id:submission,user_id:learner,organization_id:org,activity_id:activity.id,draft:label+' synthetic reviewed prerequisite',self_scores:{communication:1},assistance:'recognition',answers:{}}),'PLAN_SUBMISSION_FIXTURE_FAILED');
    await db(admin.from('learning_evidence_history').insert({submission_id:submission,user_id:learner,organization_id:org,activity_key:activity.content_key,independent_key:submission,kind:'deliverable',competency_scores:{communication:1},assistance:'recognition',review_source:'manager',reviewed_by:owner,critical_errors:[]}),'PLAN_REVIEW_FIXTURE_FAILED');
   }
   await post('owner','/api/growth-plan',{action:'propose',organization_id:org,target:learner,due:date,goal:'communication',confirm_assign:'yes'});
   const proposal=await one('learning_development_plans',{organization_id:org,user_id:learner});const id=proposal.id;
   check(proposal.proposed_by===owner&&proposal.goals[0].baseline===1,'CANONICAL_PLAN_PROPOSAL_FAILED');
   const payload={action:'accept',organization_id:org,plan_id:id,revision:'1'};
   await denied('outsider','/api/growth-plan',payload);await post('learner','/api/growth-plan',payload);
   let plan=await one('learning_development_plans',{id,organization_id:org});check(plan.state==='accepted'&&plan.revision===2,'PLAN_CONSENT_NOT_PERSISTED');
   const stale=await person('learner').ctx.request.post(assertQAWrite(target,'/api/growth-plan'),{headers:{...headers,Origin:target.origin},form:payload,maxRedirects:0});
   check(stale.status()===303&&new URL(stale.headers().location,target.origin).searchParams.get('error')==='PLAN_CONFLICT','STALE_PLAN_REVISION_ACCEPTED');
   await post('learner','/api/growth-plan',{...payload,action:'comment',revision:'2',comment:label+' comentario del empleado'});
   plan=await one('learning_development_plans',{id,organization_id:org});check(plan.state==='commented'&&plan.revision===3,'PLAN_COMMENT_NOT_PERSISTED');
   return {operations:['synthetic-reviewed-prerequisites','authorized-proposal-from-canonical-competencies','employee-consent','stale-revision-denied','comment','foreign-company-denied']};
  });
  await run('learning-roi',async()=>{
   cleanup('impact_studies',{organization_id:org});
   const form={action:'save',organization_id:org,name:label,metric:'QA synthetic output',unit:'cases',better:'higher',baseline_label:'QA baseline',after_label:'QA after',training_cost:'100',value_per_unit:'10',currency:'MXN',method_notes:'Synthetic QA values, no causal claim'};
   await post('owner','/api/teams/impact',form);
   const study=await one('impact_studies',{organization_id:org});
   for(const [cohort,period,mean] of [['trained','baseline','10'],['trained','after','15'],['comparison','baseline','10'],['comparison','after','12']])await post('owner','/api/teams/impact',{action:'measure',organization_id:org,study_id:study.id,cohort,period,mean,sample_size:'20',source:'Synthetic isolated QA fixture'});
   const measures=await db(admin.from('impact_measurements').select('*').eq('study_id',study.id),'IMPACT_READ_FAILED');check(measures.length===4,'IMPACT_MEASURES_NOT_PERSISTED');
   const foreign=await person('outsider').ctx.request.post(assertQAWrite(target,'/api/teams/impact'),{headers:{...headers,Origin:target.origin},form:{...form,study_id:study.id},maxRedirects:0});check(foreign.status()===303&&new URL(foreign.headers().location,target.origin).searchParams.has('error'),'FOREIGN_IMPACT_WRITE_ACCEPTED');
   check((await visit(person('owner'),'/teams/'+org+'/impact?s='+study.id)).status===200,'IMPACT_UI_FAILED');
   return {operations:['create-study','persist-four-measurements','render-results','foreign-company-denied']};
  });
  await run('campaigns',async()=>{
   const courseId=randomUUID();cleanup('course_drafts',{id:courseId,created_by:owner});
   cleanup('organization_course_assignments',{organization_id:org,user_id:learner});cleanup('suite_training_campaigns',{organization_id:org});
   const content={title:label+' synthetic course',summary:'Disposable QA course prerequisite, no real learner content.',audience:'QA synthetic personas',modules:[{title:'QA module',lessons:[{title:'QA lesson',body:'Synthetic learning content used only by disposable QA identities.',minutes:5}]}]};
   await db(admin.from('course_drafts').insert({id:courseId,slug:'nara-qa-'+fixture.runId,created_by:owner}),'QA_COURSE_FIXTURE_FAILED');
   await db(admin.from('course_draft_versions').insert({course_id:courseId,version:1,content,content_hash:createHash('sha256').update(JSON.stringify(content)).digest('hex'),author_id:owner,state:'published'}),'QA_COURSE_VERSION_FIXTURE_FAILED');
   const actor=person('owner');await visit(actor,'/teams/'+org+'/training-campaigns');
   check(await actor.page.locator('select[name="course_id"] option[value="'+courseId+'"]').count()===1,'PUBLISHED_QA_COURSE_REQUIRED');
   await db(admin.from('organization_course_assignments').insert({organization_id:org,user_id:learner,course_id:courseId,competency:'communication',emphasis:'base',due_at:future,assigned_by:owner}),'CAMPAIGN_ASSIGNMENT_FIXTURE_FAILED');
   const form={organization_id:org,action:'create',course_id:courseId,title:label,target:learner,starts_at:future.slice(0,16),due_at:new Date(Date.now()+14*86400000).toISOString().slice(0,16)};
   await denied('outsider','/api/teams/training-campaigns',form);await post('owner','/api/teams/training-campaigns',form);
   let campaign=await one('suite_training_campaigns',{organization_id:org});check(campaign.state==='scheduled','CAMPAIGN_NOT_SCHEDULED');
   await post('owner','/api/teams/training-campaigns',{...form,action:'reschedule',campaign_id:campaign.id,updated_at:campaign.updated_at,starts_at:new Date(Date.now()+8*86400000).toISOString().slice(0,16)});
   await post('owner','/api/teams/training-campaigns',{organization_id:org,action:'cancel',campaign_id:campaign.id});
   campaign=await one('suite_training_campaigns',{id:campaign.id,organization_id:org});check(campaign.state==='cancelled','CAMPAIGN_NOT_CANCELLED');
   return {operations:['published-course-assignment-prerequisite','schedule-future-only','reschedule','cancel-before-delivery','foreign-company-denied']};
  });
  await run('notificaciones',async()=>{
   cleanup('notice_preferences',{user_id:learner});
   await post('learner','/api/notifications',{action:'preferences',enabled:'assignment'});
   let preference=await one('notice_preferences',{user_id:learner});check(!preference.disabled_types.includes('assignment')&&preference.disabled_types.includes('ticket'),'NOTICE_PREFERENCE_NOT_PERSISTED');
   await post('learner','/api/notifications',{action:'preferences',enabled:'ticket'});
   preference=await one('notice_preferences',{user_id:learner});check(preference.disabled_types.includes('assignment')&&!preference.disabled_types.includes('ticket'),'NOTICE_PREFERENCE_UPDATE_FAILED');
   return {operations:['save-preference','update-preference'],pending:['email-delivery-sink']};
  });
  await run('idiomas',async()=>{
   const checked=[];
   for(const locale of ['es','en','pt','fr']){
    const response=await post('learner','/api/locale',{locale},true,200);check((await response.json()).saved,'LOCALE_NOT_SAVED');
    const account=await admin.auth.admin.getUserById(learner);check(!account.error&&account.data.user.user_metadata.locale===locale,'LOCALE_NOT_PERSISTED');
    const r=await visit(person('learner'),'/inicio?vista=alumno');check(r.status===200,'LOCALIZED_PAGE_FAILED');
    const lang=await person('learner').page.locator('html').getAttribute('lang');check(lang?.startsWith(locale),'LOCALIZED_HTML_LANGUAGE_MISMATCH');
    check(await person('learner').page.locator('main').last().innerText().then(s=>s.trim().length>30),'LOCALIZED_CONTENT_EMPTY');
    checked.push(locale);
   }
   await post('learner','/api/locale',{locale:'es'},true,200);
   return {operations:['save-user-locale','reload-server-content'],locales:checked};
  });
  await run('movilidad',async()=>{
   cleanup('suite_career_targets',{organization_id:org,user_id:learner});
   await db(admin.from('organization_memberships').update({learning_position_key:'customer_success'}).eq('organization_id',org).eq('user_id',learner),'MOBILITY_FIXTURE_FAILED');
   await db(admin.from('organization_memberships').update({learning_position_key:'manager_team_lead'}).eq('organization_id',org).eq('user_id',manager),'MOBILITY_FIXTURE_FAILED');
   const payload={organization_id:org,action:'save',target:'manager_team_lead',motivation:label+' objetivo personal de desarrollo'};
   await denied('outsider','/api/growth/mobility-target',payload);await post('learner','/api/growth/mobility-target',payload);
   const goal=await one('suite_career_targets',{organization_id:org,user_id:learner});check(goal.target_position_key==='manager_team_lead','MOBILITY_TARGET_NOT_PERSISTED');
   await post('learner','/api/growth/mobility-target',{organization_id:org,action:'remove'});
   check((await db(admin.from('suite_career_targets').select('user_id').eq('organization_id',org).eq('user_id',learner),'MOBILITY_READ_FAILED')).length===0,'MOBILITY_TARGET_NOT_REMOVED');
   return {operations:['save-own-aspiration','persist','remove','foreign-company-denied']};
  });
  await run('onboarding',async()=>{
   cleanup('onboarding_milestone_confirmations',{organization_id:org,user_id:learner});
   const payload={organization_id:org,user_id:learner,milestone:'d30-tools-ready',action:'confirm',note:label+' herramientas revisadas'};
   await post('manager','/api/onboarding/milestone',payload);
   let milestone=await one('onboarding_milestone_confirmations',{organization_id:org,user_id:learner,milestone_key:'d30-tools-ready'});check(!milestone.revoked_at,'ONBOARDING_CONFIRM_FAILED');
   await post('manager','/api/onboarding/milestone',{...payload,action:'revoke'});
   milestone=await one('onboarding_milestone_confirmations',{organization_id:org,user_id:learner,milestone_key:'d30-tools-ready'});check(Boolean(milestone.revoked_at),'ONBOARDING_REVOKE_FAILED');
   return {operations:['manager-confirm','persist','manager-revoke']};
  });
  await run('prisma',async()=>{
   const id='nara-'+fixture.runId;
   cleanups.push(async()=>{const r=await admin.rpc('nara_qa_cleanup_attempt',{p_actor:learner,p_run_id:fixture.runId,p_attempt_id:id});if(r.error||r.data!==true)throw Error('PRISMA_CLEANUP_UNVERIFIED');});
   await post('learner','/api/detroid',{action:'start',id,company:label+' empresa ficticia'},true,201);
   const read=await person('learner').ctx.request.get(target.origin+'/api/detroid?id='+encodeURIComponent(id),{headers,maxRedirects:0});
   check(read.status()===200,'PRISMA_ATTEMPT_NOT_PERSISTED');const before=await read.json();
   const revision=before.revision??before.attempt?.revision;
   check(Number.isInteger(revision),'PRISMA_REVISION_MISSING');
   let current=await (await post('learner','/api/detroid',{action:'rename',id,revision,company:label+' empresa renombrada'},true,200)).json();
   for(let step=0;!current.finished&&step<20;step++){
    check(current.choices?.length>0,'PRISMA_NO_VALID_DECISION');
    const command={requestId:randomUUID(),node:current.node,choice:current.choices[0].id,reason:'Revisé las alternativas y sus consecuencias en este caso ficticio QA.',confidence:75,assistance:'independent'};
    const payload={action:'submit',id,revision:current.revision,command};
    current=await (await post('learner','/api/detroid',payload,true,200)).json();
    const replay=await (await post('learner','/api/detroid',payload,true,200)).json();check(replay.revision===current.revision,'PRISMA_RETRY_NOT_IDEMPOTENT');
   }
   check(current.finished,'PRISMA_NOT_FINISHED');
   const debrief=await person('learner').ctx.request.get(target.origin+'/api/detroid?id='+encodeURIComponent(id)+'&view=debrief',{headers,maxRedirects:0});check(debrief.status()===200,'PRISMA_DEBRIEF_FAILED');
   const foreign=await person('outsider').ctx.request.get(target.origin+'/api/detroid?id='+encodeURIComponent(id),{headers,maxRedirects:0});check([401,403,404].includes(foreign.status()),'PRISMA_FOREIGN_ATTEMPT_VISIBLE');
   return {operations:['start','reload-persisted-attempt','rename','complete-decisions','idempotent-retry','debrief','foreign-user-denied']};
  });
  await run('conversation-lab',async()=>{
   cleanup('prisma_conversation_attempts',{user_id:learner});
   const commands=[];
   // Replay through the actual stateless API to obtain only currently available choices.
   let view;
   for(let step=0;step<20;step++){
    const r=await post('learner','/api/prisma/conversation',{conversation:'conv_contract_negotiation',difficulty:'guided',locale:'es',commands},true,200);
    check(r.status()===200,'CONVERSATION_REPLAY_FAILED');view=await r.json();if(view.finished)break;
    check(view.current?.replies?.length>0,'CONVERSATION_NO_VALID_DECISION');
    commands.push({requestId:randomUUID(),node:view.current.turn,choice:view.current.replies[0].id,reason:'Exploré las alternativas de la conversación ficticia antes de decidir.',confidence:75,assistance:'guided'});
   }
   check(view?.finished,'CONVERSATION_NOT_FINISHED');
   await post('learner','/api/prisma/conversation/attempts',{action:'save',attemptId:null,conversation:'conv_contract_negotiation',difficulty:'guided',commands},true,200);
   const rows=await db(admin.from('prisma_conversation_attempts').select('*').eq('user_id',learner),'CONVERSATION_READ_FAILED');check(rows.length===1&&rows[0].conversation_id==='conv_contract_negotiation','CONVERSATION_NOT_PERSISTED');
   check(rows[0].finished&&rows[0].commands.length===commands.length,'CONVERSATION_RESULTS_NOT_PERSISTED');
   const read=await person('learner').ctx.request.get(target.origin+'/api/prisma/conversation/attempts',{headers,maxRedirects:0});check(read.status()===200&&(await read.json()).attempts.some(x=>x.id===rows[0].id),'CONVERSATION_NOT_RESUMABLE');
   await post('learner','/api/prisma/conversation/attempts',{action:'delete',attemptId:rows[0].id},true,200);
   check((await db(admin.from('prisma_conversation_attempts').select('id').eq('user_id',learner),'CONVERSATION_READ_FAILED')).length===0,'CONVERSATION_DELETE_FAILED');
   return {operations:['complete-decisions','save-derived-results','resume','delete']};
  });
 }finally{
  let clean=true;
  for(const remove of cleanups.reverse())try{await remove();}catch{clean=false;}
  results.push({module:'stateful-cleanup',status:clean?'PASS':'FAIL',reason:clean?'ALL_REGISTERED_ROWS_REMOVED':'QA_STATEFUL_CLEANUP_UNVERIFIED'});
 }
 return results;
}
