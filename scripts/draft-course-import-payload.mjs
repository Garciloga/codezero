// Builds idempotent import payloads for supabase/sandbox/migrations/20261024120000_draft_course_content_import.sql.
// Usage: node scripts/draft-course-import-payload.mjs > payloads.json   (does not touch any database)
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import {fileURLToPath} from "node:url";
const dir=path.join(path.dirname(fileURLToPath(import.meta.url)),"../docs/curriculum-drafts/2026-10/practice-packs");
// Learner-facing text only: instructor keys are never copied into translations.
const unitText=unit=>({title:unit.title,reading:unit.reading,practices:unit.practices.map(p=>({id:p.id,title:p.title,task:p.task??p.demand,required:p.required}))});
export function coursePayload(pack,raw,translated=[]){
 const units=pack.levels.flatMap((level,li)=>level.units.map((unit,i)=>({
  unit_id:unit.id,level_number:level.number,position:i+1,title:unit.title,
  reading:unit.reading,practices:unit.practices,
  instructor:unit.instructor,practice_dataset:unit.practiceDataset,
  translations:Object.fromEntries(translated.map(t=>{
   const tu=t.pack.levels[li]?.units[i];
   if(!tu||tu.id!==unit.id)throw Error("TRANSLATION_MISMATCH "+t.pack.language+" "+unit.id);
   return [t.pack.language,unitText(tu)];
  }))
 })));
 const hash=crypto.createHash("sha256").update(raw);for(const t of translated)hash.update(t.raw);
 const locale_states={es:"es",en:"beta-pending",pt:"beta-pending",fr:"beta-pending",...pack.localeStates};
 for(const t of translated)locale_states[t.pack.language]="beta-owner-approved-no-native-review";
 return {course_key:pack.key.replaceAll("-","_"),version:pack.edition,title:pack.title,
  content_hash:hash.digest("hex"),unit_count:units.length,locale_states,units};
}
export function allPayloads(){
 return fs.readdirSync(dir).filter(f=>f.endsWith(".json")).sort().map(f=>{
  const raw=fs.readFileSync(path.join(dir,f),"utf8");
  const translated=["en","pt","fr"].map(lang=>path.join(dir,"i18n",lang,f)).filter(p=>fs.existsSync(p))
   .map(p=>{const r=fs.readFileSync(p,"utf8");return {raw:r,pack:JSON.parse(r)};});
  return coursePayload(JSON.parse(raw),raw,translated);
 });
}
if(process.argv[1]===fileURLToPath(import.meta.url))process.stdout.write(JSON.stringify(allPayloads())+"\n");
