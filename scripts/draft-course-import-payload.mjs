// Builds idempotent import payloads for supabase/sandbox/migrations/20261024120000_draft_course_content_import.sql.
// Usage: node scripts/draft-course-import-payload.mjs > payloads.json   (does not touch any database)
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import {fileURLToPath} from "node:url";
const dir=path.join(path.dirname(fileURLToPath(import.meta.url)),"../docs/curriculum-drafts/2026-10/practice-packs");
export function coursePayload(pack,raw){
 const units=pack.levels.flatMap(level=>level.units.map((unit,i)=>({
  unit_id:unit.id,level_number:level.number,position:i+1,title:unit.title,
  reading:unit.reading,practices:unit.practices,
  instructor:unit.instructor,practice_dataset:unit.practiceDataset
 })));
 return {course_key:pack.key.replaceAll("-","_"),version:pack.edition,title:pack.title,
  content_hash:crypto.createHash("sha256").update(raw).digest("hex"),unit_count:units.length,
  locale_states:pack.localeStates??{es:"es",en:"beta-pending",pt:"beta-pending",fr:"beta-pending"},units};
}
export function allPayloads(){
 return fs.readdirSync(dir).filter(f=>f.endsWith(".json")).sort().map(f=>{
  const raw=fs.readFileSync(path.join(dir,f),"utf8");return coursePayload(JSON.parse(raw),raw);
 });
}
if(process.argv[1]===fileURLToPath(import.meta.url))process.stdout.write(JSON.stringify(allPayloads())+"\n");
