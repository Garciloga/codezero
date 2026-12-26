// Imports the 19 draft practice courses (with EN/PT/FR translations) into a Supabase project.
// Dry run by default. The target project ref must be confirmed explicitly so QA and production are never mixed up.
//   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/draft-course-import.mjs --project <ref> [--apply] [--publish]
// --apply imports (idempotent: unchanged versions are skipped). --publish also records the owner's approval
// (given on 2026-10-24) and publishes each version. Requires migration 20261025160000_draft_courses_practice_flow.sql.
import {createClient} from "@supabase/supabase-js";
import {allPayloads} from "./draft-course-import-payload.mjs";

const args=process.argv.slice(2);
const project=args[args.indexOf("--project")+1];
const apply=args.includes("--apply"),publish=args.includes("--publish");
const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
if(!args.includes("--project")||!/^[a-z]{20}$/.test(project??""))throw Error("Indica --project <ref de 20 letras>");
if(!url||new URL(url).hostname!==project+".supabase.co")throw Error("NEXT_PUBLIC_SUPABASE_URL no corresponde a --project "+project);
const payloads=allPayloads();
console.log(`${payloads.length} cursos, ${payloads.reduce((a,p)=>a+p.unit_count,0)} unidades → ${project}${apply?"":" (simulación: añade --apply para importar)"}`);
if(!apply)process.exit(0);
if(!key)throw Error("Falta SUPABASE_SECRET_KEY");
const db=createClient(url,key,{auth:{persistSession:false}});
const call=async(fn,params)=>{const {data,error}=await db.rpc(fn,params);if(error)throw Error(fn+": "+error.message);return data;};
for(const p of payloads){
 const result=await call("import_draft_course_version",{p_course:p});
 let line=`${p.course_key} ${p.version}: ${result}`;
 if(publish){
  await call("approve_draft_course_version",{p_course:p.course_key,p_version:p.version,p_note:"Aprobación académica y de traducciones del propietario, 2026-10-24"});
  await call("publish_draft_course_version",{p_course:p.course_key,p_version:p.version});
  line+=" · aprobado y publicado";
 }
 console.log(line);
}
