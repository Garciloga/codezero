// Independent connections against a NEW local PostgreSQL database ONLY.
// DETROID_PG_TEST_DSN=postgresql://postgres:postgres@127.0.0.1:54322/detroid_test_cas \
// DETROID_PG_TEST_DISPOSABLE=YES node scripts/detroid-postgres-concurrency-check.mjs
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const dsn=process.env.DETROID_PG_TEST_DSN;
if(!dsn||process.env.DETROID_PG_TEST_DISPOSABLE!=='YES')throw Error('Disposable test DB env vars required');
const u=new URL(dsn),database=decodeURIComponent(u.pathname.slice(1));
if(!['localhost','127.0.0.1','[::1]','::1'].includes(u.hostname)||!/^detroid_test_[a-z0-9_]+$/.test(database))
 throw Error('Refusing remote/non-disposable database');
// On Windows, Docker contains the psql binary and the mounted migration SQL.
// Direct docker exec avoids POSIX shell shims and Windows host paths in -f.
const dockerContainer=process.env.DETROID_PG_DOCKER_CONTAINER;
if(dockerContainer&&!/^detroid-dba-test-[0-9]+$/.test(dockerContainer))
 throw Error('Refusing unexpected Docker container name');
const actor='00000000-0000-4000-8000-000000000071',id='detroid_postgres_cas_stress_12';
const lit=x=>"'"+String(x).replaceAll("'","''")+"'";
function psql(command,kind='-c'){
 return new Promise((resolve,reject)=>{
  const psqlArgs=[dsn,'-v','ON_ERROR_STOP=1','-qAtX',kind,command];
  const executable=dockerContainer?'docker':'psql';
  const args=dockerContainer?['exec','-i',dockerContainer,'psql',...psqlArgs]:psqlArgs;
  const child=spawn(executable,args,{stdio:['ignore','pipe','pipe']});
  let out='',err='';
  child.stdout.setEncoding('utf8').on('data',v=>out+=v);
  child.stderr.setEncoding('utf8').on('data',v=>err+=v);
  child.on('error',reject);
  child.on('close',code=>code===0?resolve(out.trim()):reject(Error(err||'psql exited '+code)));
 });
}
const asRole=query=>psql('SET ROLE service_role; SELECT '+query+';');
function attempt(revision,commands){
 return {id,ownerId:actor,organizationId:null,scenarioId:'account-in-risk',
  scenarioVersion:1,company:'Detroid DBA synthetic',revision,commands};
}
async function rpc(action,expected,body){
 const query='(public.detroid_attempt_store('+lit(actor)+'::uuid,'+lit(action)+','+lit(id)+','+
  (expected===null?'null':expected)+','+lit(JSON.stringify(body))+'::jsonb))->>'+lit('applied');
 return (await asRole(query))==='true';
}
let applied=false;
try{
 // Refuse any user relation, not just Detroid tables: protects other local databases
 // that happen to match the naming convention.
 const nonEmpty=await psql("select exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p','v','m','f') and n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg_toast%' and n.nspname not like 'pg_temp_%')");
 assert.equal(nonEmpty,'f','Refusing non-empty database: use a fresh disposable local database');
 await psql("DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF; END $$;"+
  " CREATE TABLE public.profiles(id uuid primary key,status text not null);"+
  " GRANT USAGE ON SCHEMA public TO service_role; GRANT SELECT,UPDATE ON public.profiles TO service_role;"+
  " INSERT INTO public.profiles VALUES("+lit(actor)+",'active');");
 // Docker sees SQL only under the dedicated read-only mount.
 // Direct local psql continues to use the native filesystem path.
 const migrationFile=dockerContainer
  ?'/detroid-migrations/20261028045100_detroid_attempt_store.sql'
  :fileURLToPath(new URL('../supabase/migrations/20261028045100_detroid_attempt_store.sql',import.meta.url));
 await psql(migrationFile,'-f');
 applied=true;
 const insertResults=await Promise.all(Array.from({length:12},()=>rpc('insert',null,attempt(0,[]))));
 assert.equal(insertResults.filter(Boolean).length,1,'only one INSERT should succeed');
 const writers=await Promise.all(Array.from({length:12},(_,i)=>rpc('compare_and_swap',0,attempt(1,[{
  requestId:'stress_'+(i+1),node:'request',choice:'promise',reason:'Isolated database race test.',
  confidence:70,assistance:'independent'}]))));
 assert.equal(writers.filter(Boolean).length,1,'only one compare-and-swap should succeed');
 const row=JSON.parse(await asRole('row_to_json(t)::text FROM (SELECT revision,jsonb_array_length(commands) AS count,commands->0 AS command FROM codezero_private.detroid_attempts WHERE id='+lit(id)+') t'));
 assert.equal(row.revision,1);
 assert.equal(row.count,1);
 assert.equal(await rpc('compare_and_swap',0,attempt(1,[])),false);
 const invalid={...row.command,requestId:'bad/identifier'};
 await assert.rejects(rpc('compare_and_swap',1,attempt(2,[row.command,invalid])),/INVALID_REQUEST_ID/);
 console.log('PASS: independent psql processes; 1/12 insert, 1/12 CAS, single revision and command, invalid requestId rejected');
}finally{
 if(applied){
  try{await psql('DELETE FROM codezero_private.detroid_attempts WHERE id='+lit(id)+' AND owner_id='+lit(actor)+'::uuid;');}
  catch(e){console.error('Cleanup failed in disposable DB:',e.message);}
 }
}
