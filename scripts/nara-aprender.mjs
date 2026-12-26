#!/usr/bin/env node
/**
 * Nara learns from anonymous gaps and votes, and PROPOSES — the owner approves.
 *
 *   npm run nara:aprender                       reads Garciloga's own Supabase (read-only)
 *   npm run nara:aprender -- --input=datos.json offline: {"questions":[…],"votes":[…]}
 *   npm run nara:aprender -- --min=3            minimum times a phrase must be asked (default 3, never below 3)
 *   npm run nara:aprender -- --purge            ALSO runs the 90-day retention purge (the only write)
 *
 * Output (local, git-ignored): .cache/nara-learning/report-YYYY-MM-DD.md and .proposal.json
 * Nothing is published, applied to production or sent anywhere.
 */
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {buildReport,clusterQuestions,proposeGuideCandidates,proposeSourceWeights,proposeSynonyms,MIN_REPORT_COUNT} from '../lib/nara/learning.mjs';
import {LEARNED_SYNONYMS} from '../lib/nara/learned-lexicon.mjs';
import {NARA_PRODUCTION_SUPABASE_REF,NARA_QA_SUPABASE_REF} from '../lib/nara/site-storage-guard.mjs';
import {redactQuestionForMemory} from '../lib/nara/question-memory.mjs';

const args=process.argv.slice(2);
const flag=name=>args.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3);
const minCount=Math.max(MIN_REPORT_COUNT,Number(flag('min')||MIN_REPORT_COUNT)||MIN_REPORT_COUNT);
const input=flag('input');
const root=process.cwd();

async function readRemote(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
  if(!url||!key||key.length<20){
    console.error('NOT RUN: faltan NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY. Usa --input=datos.json para una corrida sin conexión.');
    process.exit(2);
  }
  const host=new URL(url).hostname;
  if(![NARA_QA_SUPABASE_REF,NARA_PRODUCTION_SUPABASE_REF].some(ref=>host===ref+'.supabase.co')){
    console.error('NOT RUN: el proyecto de Supabase no es uno de Garciloga (QA o producción). Nara solo aprende en infraestructura propia.');
    process.exit(2);
  }
  const {createClient}=await import('@supabase/supabase-js');
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const since=new Date(Date.now()-90*86400000).toISOString().slice(0,10);
  const questions=await db.from('nara_question_memory').select('question_text,times_asked').gt('first_seen_on',since).order('times_asked',{ascending:false}).limit(5000);
  const votes=await db.from('nara_source_votes').select('source_url,vote_day,helpful_count,not_helpful_count').gt('vote_day',since).limit(20000);
  if(questions.error||votes.error)throw Error('NARA_MEMORY_UNREADABLE (¿ya se aplicó la migración 20261116120000?)');
  let purged=null;
  if(args.includes('--purge')){
    const result=await db.rpc('nara_purge_expired_memory');
    if(result.error)throw Error('NARA_PURGE_FAILED');
    purged=result.data;
  }
  return {questions:questions.data,votes:votes.data,purged};
}

const data=input?JSON.parse(await readFile(resolve(root,input),'utf8')):await readRemote();

// Pages used to verify proposals: the public snapshot if it exists, otherwise the usage guides.
let pages,pagesSource;
try{
  const snapshot=JSON.parse(await readFile(resolve(root,'.cache/nara-site-snapshot.json'),'utf8'));
  if(snapshot.source==='https://garciloga.com'&&Array.isArray(snapshot.pages)&&snapshot.pages.length){
    pages=snapshot.pages;pagesSource='snapshot público de garciloga.com';
  }
}catch{}
if(!pages){
  const {usageGuides,usageGuideText}=await import('../lib/public-usage-guides.ts');
  pages=usageGuides.map(g=>({url:'https://garciloga.com/guias/'+g.slug,title:g.title+' · Garciloga',text:usageGuideText(g)}));
  pagesSource='solo guías de uso (no hay snapshot; corre npm run nara:site:learn para uno completo)';
}

// Defense in depth for offline files and any records written before hardening.
// Never copy raw input or arbitrary extra fields to the owner report.
const safeQuestions=(Array.isArray(data.questions)?data.questions:[]).flatMap(row=>{
  const redacted=redactQuestionForMemory(row?.question_text);
  const count=Number(row?.times_asked);
  return redacted.storable&&Number.isSafeInteger(count)&&count>0&&count<=1000000
    ?[{question_text:redacted.text,times_asked:count}]:[];
});
const clusters=clusterQuestions(safeQuestions);
const synonyms=proposeSynonyms(clusters,pages,{minCount,existing:LEARNED_SYNONYMS});
const solved=new Set(synonyms.map(s=>s.example));
const guides=proposeGuideCandidates(clusters,pages,{minCount,solved});
const publicSources=new Set(pages.map(page=>page.url));
const weights=proposeSourceWeights(data.votes).filter(row=>publicSources.has(row.url));
const generatedAt=new Date().toISOString();
const report=buildReport({clusters,synonyms,guides,weights,meta:{
  generatedAt,pages:pages.length,pagesSource,questionRows:data.questions.length,minCount}});

const dir=resolve(root,'.cache/nara-learning');
await mkdir(dir,{recursive:true});
const stamp=generatedAt.slice(0,10);
await writeFile(resolve(dir,`report-${stamp}.md`),report.markdown+'\n',{mode:0o600});
await writeFile(resolve(dir,`report-${stamp}.proposal.json`),JSON.stringify(report.proposal,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({
  report:`.cache/nara-learning/report-${stamp}.md`,proposal:`.cache/nara-learning/report-${stamp}.proposal.json`,
  questionRows:data.questions.length,clusters:clusters.length,
  guideCandidates:guides.length,synonymProposals:synonyms.length,
  poorSources:weights.filter(w=>w.enoughVotes&&w.weight<1).length,
  purgedRows:data.purged??'no ejecutado',
  applied:'NADA: son propuestas; el propietario aprueba antes de producción'
},null,2));
