// Cierre de Business Expansion: cron de alertas, enlace de hitos, adaptador de Knowledge y separación de las dos Naras.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {runBusinessAlerts} from '../lib/business-operations/alerts-job.mjs';
import {LINKABLE_MILESTONES,availableMilestones,parseOnboardingTasks} from '../lib/business-operations/domain.mjs';
import {questionTerms,accentVariants,knowledgeQuery,bestExcerpt,createKnowledgeAdapter} from '../lib/business-operations/knowledge-adapter.mjs';
import {buildBusinessContext} from '../lib/business-operations/contracts.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('cron: resume empresas y no se detiene por una que falló',async()=>{
 const log=[],r=await runBusinessAlerts(async()=>({data:[{organization_id:'a',items:3,notices:2,error_code:null},{organization_id:'b',items:0,notices:0,error_code:'P0001'},{organization_id:'c',items:1,notices:1,error_code:null}],error:null}),{log:x=>log.push(x)});
 assert.deepEqual(r,{status:'partial',companies:3,items:4,notices:3,failed:1});
 assert.deepEqual(log.map(x=>JSON.parse(x)),[{type:'business_ops_alerts_company_failed',organization_id:'b',code:'P0001'}]);
});
test('cron: función ausente, excepción o módulo apagado nunca lanzan ni filtran el mensaje de error',async()=>{
 const log=[];
 for(const scan of [async()=>({data:null,error:{code:'PGRST202',message:'dato privado'}}),async()=>{throw Error('dato privado');}])assert.equal((await runBusinessAlerts(scan,{log:x=>log.push(x)})).status,'failed');
 assert.equal(log.length,2);assert.ok(!log.join().includes('privado'));
 let called=false;assert.equal((await runBusinessAlerts(async()=>{called=true;},{enabled:false})).status,'disabled');assert.equal(called,false);
});
test('cron: usa el cron diario existente y corre antes de los pasos que pueden fallar',()=>{
 const job=read('lib/operations-server.ts');
 assert.ok(job.indexOf("rpc('business_ops_scan_alerts_system')")>0&&job.indexOf("rpc('business_ops_scan_alerts_system')")<job.indexOf("rpc('retention_org_signals')"));
 assert.equal(JSON.parse(read('vercel.json')).crons.filter(c=>/business/.test(c.path)).length,0);
});
test('hitos: las claves enlazables son las que Personas confirma a mano',()=>{
 const manual=[...read('lib/people-development.ts').matchAll(/\{key:'([^']+)',phase:\d+,kind:'manual'/g)].map(m=>m[1]);
 assert.deepEqual([...LINKABLE_MILESTONES],manual);
 const copy=read('lib/business-operations/i18n.ts');for(const k of manual)assert.equal(copy.split(`'milestone.${k}':`).length,3,k+' en español e inglés');
});
test('hitos: la plantilla acepta uno por fase y rechaza claves inventadas, repetidas o de otra fase',()=>{
 assert.equal(parseOnboardingTasks('Uno a uno | d30 | manager | task | | d30-first-one-on-one')[0].milestone_key,'d30-first-one-on-one');
 assert.ok(!('milestone_key' in parseOnboardingTasks('Uno a uno | d30 | manager')[0]));
 for(const t of ['X1 | d30 | manager | task | | d30-inventado','X1 | d60 | manager | task | | d30-tools-ready','X1 | d30 | manager | task | | d30-tools-ready\nX2 | d30 | manager | task | | d30-tools-ready'])assert.throws(()=>parseOnboardingTasks(t),/INVALID_MILESTONE/);
 assert.deepEqual(availableMilestones('d30',['d30-tools-ready']),['d30-first-one-on-one']);assert.deepEqual(availableMilestones('day1'),[]);
});

const ctx=role=>buildBusinessContext({organizationId:'o',actorId:'u',role,correlationId:'c'});
const doc=(id,title,body,more={})=>({id,organization_id:'o',status:'published',visibility:'organization',title,body,kind:'procedure',current_version:1,...more});
const DOCS=[doc('1','Política de reembolsos','Introducción general del documento para todo el equipo de finanzas.\n\nLos reembolsos se autorizan en cinco días hábiles y requieren comprobante.'),doc('2','Alta de proveedores','Para dar de alta un proveedor valida su RFC con finanzas.'),doc('3','Sucesión','La sucesión de la dirección se revisa cada trimestre.',{visibility:'leads'}),doc('4','Reembolsos ajenos','Reembolsos política',{organization_id:'x'}),doc('5','Reembolsos borrador','Política de reembolsos',{status:'draft'})];
const ask=(q,role='learner')=>createKnowledgeAdapter(async()=>DOCS).query(ctx(role),q);
test('Knowledge: responde una pregunta normal con el párrafo literal que contiene la evidencia',async()=>{
 const {results}=await ask('¿Cuál es la politica de reembolsos de la empresa?');
 assert.deepEqual(results.map(r=>r.id),['1']);assert.equal(results[0].excerpt,'Los reembolsos se autorizan en cinco días hábiles y requieren comprobante.');
 assert.deepEqual((await ask('¿Cómo doy de alta a un proveedor?')).results.map(r=>r.id),['2']);
});
test('Knowledge: sin evidencia suficiente no hay respuesta',async()=>{
 for(const q of ['¿Quién ganó el partido de futbol?','¿Cuál es la política de vacaciones por maternidad?','¿Qué es esto?',''])assert.deepEqual((await ask(q)).results,[],q);
});
test('Knowledge: sólo líderes reciben artículos para líderes; nunca borradores ni otra empresa',async()=>{
 assert.deepEqual((await ask('sucesión de la dirección')).results,[]);assert.deepEqual((await ask('sucesión de la dirección','manager')).results.map(r=>r.id),['3']);
 assert.ok(!(await ask('política de reembolsos','owner')).results.some(r=>['4','5'].includes(r.id)));
});
test('Knowledge: la consulta a Postgres no admite operadores del texto de la pregunta',()=>{
 const terms=questionTerms("reembolsos' & !x | (drop):* <-> table");assert.ok(terms.every(t=>/^[\p{L}\p{N}]+$/u.test(t)));
 assert.match(knowledgeQuery(['politica'],'any'),/política:\*|politíca:\*/);assert.ok(accentVariants('ano').includes('año'));assert.equal(knowledgeQuery(['a1','b2'],'all').split(' & ').length,2);
 assert.ok(bestExcerpt('palabra '.repeat(300),['palabra']).length<=601);
});
test('las dos Naras están separadas: la pública no conoce artículos y la de empresa no usa service_role para leerlos ni guarda preguntas',()=>{
 for(const f of ['app/api/nara/conocimiento/route.ts','lib/nara/brain.ts','lib/nara/site-retrieval-v2.mjs','lib/nara/memory-store.ts'])assert.doesNotMatch(read(f),/business_ops|knowledge-search|knowledge-adapter|business-operations/,f);
 const route=read('app/api/nara/empresa/route.ts'),search=read('lib/business-operations/knowledge-search.ts');
 assert.doesNotMatch(route+search,/createAdminSupabase|aprender|saveQuestion|nara_record/);assert.match(search,/c\.supabase\.from\('business_ops_articles'\)/);
 for(const guard of ['trustedWorkspaceMutation','getUser','opsContext','consumeRateLimit','assessNaraInput'])assert.ok(route.indexOf(guard+'(')>0,guard);
 assert.ok(route.indexOf('await opsContext(')<route.indexOf('await consumeRateLimit('));
});
test('los campos de varias opciones usan MultiSelect y envían todos los valores',()=>{
 const base='app/business/operations/[organizationId]/';
 for(const [f,names] of [['processes/[id]/page.tsx',['depends_on']],['knowledge/[id]/page.tsx',['related_article_ids','workflow_template_ids']],['coverage/page.tsx',['backup_ids','knowledge_article_ids']]])for(const n of names)assert.match(read(base+f),new RegExp(`<MultiSelect [^>]*name="${n}"`),n);
 assert.match(read('app/ui/select.tsx'),/selected\.map\(id => <input key=\{id\} type="hidden" name=\{name\}/);
});
test('migraciones: el núcleo no es ejecutable por la API y hay reversa para cada una',()=>{
 const a=read('supabase/migrations/20261226090000_business_ops_system_alerts.sql');
 assert.match(a,/revoke all on function public\.business_ops_alert_notify[^;]*business_ops_scan_alerts_core\(uuid\) from public,anon,authenticated,service_role;/);
 assert.match(a,/grant execute on function public\.business_ops_scan_alerts_system\(\) to service_role;/);assert.match(a,/if not public\.business_ops_is_lead\(p_org\) then raise exception 'FORBIDDEN'/);
 for(const f of ['20261226090000_business_ops_system_alerts','20261226091000_business_ops_onboarding_milestones']){
  const s=read(`supabase/migrations/${f}.sql`);assert.doesNotMatch(s,/drop table|delete from|truncate/i);assert.ok(fs.existsSync(new URL(`../supabase/rollbacks/${f}.down.sql`,import.meta.url)));
  for(const m of s.matchAll(/create or replace function[\s\S]*?\$\$/g))if(/security definer/.test(m[0]))assert.match(m[0],/set search_path=''/);
 }
});
