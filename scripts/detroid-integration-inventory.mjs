/** Reproducible B0 source inventory. No network, DB writes or progress scoring.
 * Reference pins and QA catalogs are dated observations, not live verification.
 */
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,relative} from 'node:path';
import {COMPETENCIES} from '../lib/competency-matrix.ts';
import {COMPETENCY_CONTRACT_VERSION} from '../lib/detroid/competency-view.ts';

const root=resolve(import.meta.dirname,'..');
const pins=JSON.parse(await readFile(resolve(root,'docs/detroid/B0-MAIN-PINS-20261026.json'),'utf8'));
const qa=JSON.parse(await readFile(resolve(root,'docs/detroid/B0-QA-CATALOG-20261026.json'),'utf8'));
const domains=[
 {epic:'G3',decision:'extend canonical competency model; never merge career preferences into validated levels',sources:['lib/competency-matrix.ts','lib/detroid/competency-view.ts','lib/detroid/evidence-candidates.ts','lib/detroid/evidence-mapping.ts','lib/role-training-reader.ts','lib/role-training-server.ts','lib/role-training-policy.ts','lib/workspace-session.ts','lib/workspace-sandbox.ts','lib/workspace-pages.ts','next.config.ts','app/competencies/page.tsx']},
 {epic:'G2',decision:'reuse published academic catalog, eligibility and existing plans; no recommendation or assignment created by this inventory',sources:['lib/development-plan.ts','lib/role-training-content.ts','lib/position-curriculum.ts','app/role-training/page.tsx','app/role-training/review/page.tsx','lib/detroid/academic-evidence.ts','lib/detroid/supabase-academic-evidence.ts','supabase/local_qa_drafts/detroid_academic_evidence.DRAFT.sql']},
 {epic:'G6',decision:'extend existing private passport; preserve certification and opt-in portfolio rules',sources:['lib/professional-passport.ts','app/pasaporte/page.tsx','app/portfolio/page.tsx','app/components/enterprise/competency-provenance.tsx']},
 {epic:'G13',decision:'reuse scoped training reader and home insights; team projection remains unimplemented',sources:['lib/home-insights.ts','lib/career-guidance.ts','lib/organization-server.ts']},
 {epic:'G17',decision:'reuse Detroid engine; corporate editor, permissions and collaboration remain unimplemented',sources:['lib/detroid/engine.ts','lib/detroid/attempt-service.ts','lib/detroid/server.ts','lib/detroid/supabase-attempt-repository.ts','supabase/local_qa_drafts/detroid_attempt_store.DRAFT.sql']},
];
const paths=[...new Set([...domains.flatMap(domain=>domain.sources),...pins.files.map(file=>file.path)])].sort();
const files=await Promise.all(paths.map(async path=>{
 const content=await readFile(resolve(root,path));
 const sha256=createHash('sha256').update(content).digest('hex');
 const gitBlob=createHash('sha1').update('blob '+content.length+'\0').update(content).digest('hex');
 const pinned=pins.files.find(file=>file.path===path);
 return {path,sha256,gitBlob,mainBlob:pinned?.gitBlob??null,mainRelation:pinned?(gitBlob===pinned.gitBlob?'identical':'different_review_required'):'not_pinned'};
}));
const tables=qa.tables.map(table=>({schema:table.schema_name,name:table.table_name,rls:table.rls_enabled,columns:table.columns.map(column=>column.name)}));
const report={format:1,date:'2026-10-26',timezone:'America/Mexico_City',reference:{main:pins.main,detroidBase:pins.detroidBase,mergeBase:pins.mergeBase,mainExclusiveCommits:pins.mainExclusiveCommits,detroidExclusiveCommits:pins.detroidExclusiveCommits,mainOnlyFiles:pins.mainOnlyFiles,mainMerged:false},
 canonical:{contractVersion:COMPETENCY_CONTRACT_VERSION,keys:Object.keys(COMPETENCIES),model:'lib/competency-matrix.ts',history:'public.learning_evidence_history',profile:'public.learning_job_profiles'},
 domains,files,qaObservation:{project:qa.project,date:qa.date,metadataOnly:true,tables,policies:qa.policies.map(policy=>({schema:policy.schemaname,table:policy.tablename,name:policy.policyname,command:policy.cmd})),detroidAttemptsInstalled:qa.detroidAttemptsInstalled},
 boundaries:['authenticated session and existing RLS are mandatory','personal and corporate evidence remain separate','simulation outcomes never grant a validated level or certificate','source IDs are private links, not public exports','QA metadata is not a real JWT or tenant test'],
 unresolved:['reconcile main-only changes and migrations before release','inventory actual publication and commercial access per activity','validate two companies and session revocation with real Auth/RLS','install and verify the candidate Detroid persistence in dedicated QA','decompose the expanded deliverable denominator; no percentage computed here'],
 progressComputed:false,status:'B0_FOCAL_INVENTORY_ONLY'};
const output=resolve(root,process.argv[2]??'docs/detroid/B0-INVENTORY-20261026.json');
if(relative(root,output).startsWith('..'))throw Error('Output must remain in the repository');
await writeFile(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,files:files.length,competencies:report.canonical.keys.length,epics:domains.length,qaMetadataOnly:true,output:relative(root,output)}));
