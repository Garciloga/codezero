/**
 * Nara QA · change-impact engine (Events A/B).
 * Given the files changed between two commits, decide which modules are
 * affected, which existing tests must run and which coverage is missing.
 * Pure functions: no network, no secrets, no writes. A selected test is a
 * plan, never evidence; only an executed PASS is evidence.
 */
import {readdirSync,readFileSync} from 'node:fs';
import {join,basename} from 'node:path';

// Source ownership per catalogued module. Extend here when a module is added;
// unmatched app/api/migration files surface as NOT_COVERED automatically.
export const MODULE_PATHS=Object.freeze({
 acceso:[/^app\/api\/qa-master\//,/^app\/(?:\(auth\)\/)?(?:login|signup|auth|reset|profile)/,/^app\/api\/auth\//,/^lib\/auth/,/^proxy\.ts$/],
 navegacion:[/^app\/admin\/page\.tsx$/, /^app\/internal\/(?:page\.tsx|nara-qa\/)/, /^app\/api\/internal\/nara-qa\//,/^app\/inicio/,/^components?\/.*(?:nav|workspace|tab)/i,/^lib\/navigation/],
 soporte:[/^app\/help/,/^app\/api\/(?:support|nara)\//,/^lib\/(?:support|nara)/],
 organizaciones:[/^app\/teams\/\[[^/]+\]\/?(?:page|layout)/,/^app\/api\/(?:company|teams|organizations?)\//,/^lib\/(?:organization|team)/],
 academia:[/^app\/(?:courses|learn|lessons|exams|certificates|diplomas)/,/^app\/teams\/[^/]+\/academy/,/^app\/api\/(?:courses|learn|lessons|exams|certificates|diplomas)\//,/^lib\/academy/],
 prisma:[/^app\/detroid(?!\/conversaciones)/,/^app\/api\/(?:prisma|detroid|decisions)/,/^lib\/prisma/],
 growthplan:[/^app\/plan-90/,/^app\/teams\/[^/]+\/growth-plan/,/^app\/api\/(?:growth-plan|growth-revisions|growth-checkins|development-plan)\//,/^lib\/growth/],
 'conversation-lab':[/^app\/detroid\/conversaciones/],
 mentormatch:[/^app\/mentoring/,/^app\/teams\/[^/]+\/mentor-match/,/^app\/api\/mentoring\//],
 onboarding:[/onboarding/],
 'one-on-one':[/one-on-one/],
 'learning-roi':[/^app\/teams\/[^/]+\/impact/,/^app\/api\/impacto\//],
 projectproof:[/project-proof/,/^app\/api\/projects\//],
 campaigns:[/training-campaigns|campaign/],
 movilidad:[/^app\/(?:pasaporte|growth\/mobility)/,/mobility/],
 finanzas:[/financ|invoice|expense|factura|gasto/i],
 pagos:[/stripe|checkout|billing|subscription|pricing|seat/i],
 notificaciones:[/notification|push|email/i],
 idiomas:[/locali[sz]ation|i18n|locale|translations?/i],
 android:[/^mobile\//,/android/i,/^\.github\/workflows\/android-apk/]
});

export function classifyFile(file){
 if(/^supabase\/migrations\/.+\.sql$/.test(file))return 'migration';
 if(/^app\/api\/.+\/route\.(?:ts|js|mjs)$/.test(file))return 'api';
 if(/^app\/.+\/page\.(?:tsx|ts|jsx|js)$|^app\/page\./.test(file))return 'page';
 if(/^tests\/.+\.test\.m?[jt]s$/.test(file))return 'test';
 if(/^\.github\/workflows\//.test(file))return 'workflow';
 if(/\.(?:md|txt)$/.test(file))return 'docs';
 if(/\.(?:tsx?|mjs|js|sql)$/.test(file))return 'source';
 return 'other';
}

// Risk-driven test obligations per changed artifact kind.
const OBLIGATIONS={
 migration:['database','rls-multitenant','negative'],
 api:['api','auth-negative','persistence'],
 page:['e2e-browser','responsive'],
 source:['unit']
};

const stem=f=>basename(f).replace(/\.(?:test\.)?(?:tsx?|mjs|jsx?|sql)$/,'').replace(/^(?:page|route|index)$/,'');
// Route segment that identifies a page/api ("app/api/growth-plan/route.ts" -> "growth-plan").
const routeKey=f=>{const p=f.split('/').filter(s=>!/^\(.*\)$|^\[.*\]$/.test(s));p.pop();return p.at(-1)??'';};

export function listTests(root){
 try{return readdirSync(join(root,'tests')).filter(f=>/\.test\.m?[jt]s$/.test(f)).map(f=>'tests/'+f).sort();}
 catch{return [];}
}

/** Tests whose source explicitly references a changed file (import path or route). */
export function referencingTests(root,file,tests){
 const kind=classifyFile(file);
 const needles=new Set();
 const noExt=file.replace(/\.(?:tsx?|mjs|jsx?)$/,'');
 needles.add(noExt);
 if(kind==='api'||kind==='page'){const k=routeKey(file);if(k.length>3)needles.add(file.replace(/\/(?:page|route)\.[a-z]+$/,''));}
 if(kind==='migration')needles.add(basename(file));
 const s=stem(file);if(s.length>5&&kind==='source')needles.add(s);
 return tests.filter(t=>{let src='';try{src=readFileSync(join(root,t),'utf8');}catch{return false;}
  return [...needles].some(n=>src.includes(n));});
}

export function buildImpactPlan({root,changedFiles,modules}){
 const tests=listTests(root);
 const affected=new Map(); // module -> {reasons:Set}
 const files=[];
 const gaps=[];
 const selected=new Map(); // test -> reasons
 const add=(t,why)=>{if(!tests.includes(t))return;(selected.get(t)??selected.set(t,new Set()).get(t)).add(why);};
 for(const file of [...new Set(changedFiles)].sort()){
  const kind=classifyFile(file);
  const owners=Object.entries(MODULE_PATHS).filter(([,rx])=>rx.some(r=>r.test(file))).map(([id])=>id)
   .filter(id=>modules.some(m=>m.id===id));
  const refs=kind==='test'?[file]:kind==='docs'||kind==='other'?[]:referencingTests(root,file,tests);
  refs.forEach(t=>add(t,kind==='test'?'changed-test':'references:'+file));
  for(const id of owners){(affected.get(id)??affected.set(id,new Set()).get(id)).add(file);
   modules.find(m=>m.id===id).unit.forEach(t=>add(t,'module:'+id));}
  const obligations=OBLIGATIONS[kind]??[];
  files.push({file,kind,modules:owners,referencingTests:refs.length,obligations});
  if(['page','api','migration'].includes(kind)&&!owners.length)
   gaps.push({file,kind,status:'NOT_COVERED',reason:'NO_MODULE_OWNS_THIS_FILE',required:obligations,
    suggestion:'Register the file in MODULE_PATHS (lib/qa-master/impact.mjs) and the module in catalog.mjs'});
  else if(['page','api','migration','source'].includes(kind)&&!refs.length&&!owners.length)
   gaps.push({file,kind,status:'NOT_COVERED',reason:'NO_TEST_REFERENCES_THIS_FILE',required:obligations,
    suggestion:'Add a test under tests/ that imports or exercises '+file});
  else if(['api','migration'].includes(kind)&&!refs.length)
   gaps.push({file,kind,status:'NOT_COVERED',reason:'MODULE_TESTS_DO_NOT_REFERENCE_FILE',required:obligations,
    suggestion:'Module contracts exist but none exercises '+file+'; add '+obligations.join('/')+' tests'});
 }
 return {schemaVersion:1,kind:'nara-qa-impact-plan-not-evidence',
  changedFiles:files.length,
  affectedModules:[...affected].map(([id,f])=>({id,files:[...f]})),
  selectedTests:[...selected].map(([test,why])=>({test,why:[...why]})).sort((a,b)=>a.test.localeCompare(b.test)),
  coverageGaps:gaps,files};
}
