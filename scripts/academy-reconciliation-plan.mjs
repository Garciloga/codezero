import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Explicit historical reconciliation, never a generic db push or automatic executor.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const files={
 courses:'20261025160000_draft_courses_practice_flow.sql',
 base:'20261026090000_learning_ecosystem_360.sql',
 automation:'20261026100000_learning_ecosystem_automation.sql',
 assets:'20261026110000_learning_ecosystem_assets.sql',
 credentials:'20261026120000_learning_ecosystem_credentials.sql',
 network:'20261026140000_learning_ecosystem_public_guilds.sql',
 schedule:'20261026150001_academy_automation_schedule_disabled.sql',
 attendance:'20261026150002_academy_live_attendance_partner_revocation_no_email.sql'
};
const sql=Object.fromEntries(Object.entries(files).map(([key,file])=>[key,readFileSync(path.join(root,'supabase/migrations',file),'utf8')]));
const scheduleStatement="insert into public.ops_schedules(kind,every_minutes,offset_minutes,priority) values('eco.daily',60,10,160) on conflict(kind) do nothing;";
if(sql.automation.split(scheduleStatement).length!==2)throw Error('Automation schedule source changed: review before rebuilding the bundle.');
const incremental=[sql.network,sql.schedule,sql.attendance].join('\n');
const bundles={
 'qa-incremental':incremental,
 'production-courses':sql.courses,
 'production-ecosystem':[sql.base,sql.automation.replace(scheduleStatement,''),sql.assets,sql.credentials,incremental].join('\n')
};
const sha=value=>createHash('sha256').update(value).digest('hex');
const selected=process.argv[2];
if(!selected){
 console.log(JSON.stringify({schemaVersion:1,execution:'none; inspect current objects and history before using any bundle',excluded:['finance','email','ios','partner invitation migration 20261026130000','Pulse email migration 20261026150000'],sources:Object.fromEntries(Object.entries(files).map(([key,file])=>[file,sha(sql[key])])),bundles:Object.fromEntries(Object.entries(bundles).map(([key,value])=>[key,{sha256:sha(value),bytes:Buffer.byteLength(value)}]))},null,2));
}else{
 if(!(selected in bundles))throw Error('Expected qa-incremental, production-courses or production-ecosystem.');
 const checks=selected==='production-courses'?readFileSync(path.join(root,'scripts/sql/course-reconciliation-assertions.sql'),'utf8'):readFileSync(path.join(root,'scripts/sql/academy-reconciliation-assertions.sql'),'utf8');
 const rehearsal=process.argv.includes('--rehearsal');
 process.stdout.write((rehearsal?'begin;\n':'')+"set local lock_timeout='3s'; set local statement_timeout='30s';\n"+bundles[selected]+'\n'+checks+(rehearsal?'\nrollback;\n':'\n'));
}
