import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {allPayloads} from './draft-course-import-payload.mjs';

// Disposable local PostgreSQL only. No URL/key from the environment is read.
// Requires a locally available postgres:17 image; never pulls an image or exposes a port.
const name='garciloga-course-restore-'+randomUUID();
function docker(args,input){
 const r=spawnSync('docker',args,{input,maxBuffer:64*1024*1024});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error(`Local Docker command failed: ${r.stderr?.toString().slice(-1500)}`);
 return r.stdout;
}
const sql=(db,input)=>docker(['exec','-i',name,'psql','-U','postgres','-d',db,'-X','-At','-v','ON_ERROR_STOP=1'],input).toString();
const functions=['import_draft_course_version(jsonb)','approve_draft_course_version(text,text,text)','publish_draft_course_version(text,text)'];
const snapshot=`select jsonb_build_object(
 'versions',(select count(*) from public.draft_course_versions),
 'units',(select count(*) from public.draft_course_units),
 'privateKeys',(select count(*) from public.draft_course_unit_keys),
 'unitHash',(select md5(string_agg(row_to_json(u)::text,'|' order by course_key,version,unit_id)) from public.draft_course_units u),
 'keyHash',(select md5(string_agg(row_to_json(k)::text,'|' order by course_key,version,unit_id)) from public.draft_course_unit_keys k),
 'rlsTables',(select count(*) from pg_class where relname like 'draft_course_%' and relkind='r' and relrowsecurity),
 'privateKeysReadable',has_table_privilege('authenticated','public.draft_course_unit_keys','SELECT'),
 'privilegedRpcExecutable',jsonb_build_array(${functions.map(f=>`has_function_privilege('authenticated','public.${f}','EXECUTE')`).join(',')})
);`;
let started=false;
try{
 docker(['run','-d','--pull=never','--name',name,'--network','none','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);started=true;
 let ready=false;
 for(let n=0;n<60;n++){
  // The image's initialization server uses only a Unix socket. Wait for the
  // final TCP listener, not that temporary server which immediately restarts.
  const r=spawnSync('docker',['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres']);
  if(r.status===0){ready=true;break;}
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 assert.ok(ready,'Local PostgreSQL did not become ready');
 docker(['exec',name,'createdb','-U','postgres','course_source']);
 const source=readFileSync('scripts/draft-course-production-migration-db-check.mjs','utf8');
 const block=source.match(/const create=\[([\s\S]*?)\]\.join/);
 assert.ok(block,'Clean-base fixture unavailable');
 const statements=[...block[1].matchAll(/"(?:[^"\\]|\\.)*"/g)].map(m=>JSON.parse(m[0]));
 sql('course_source',statements.join('\n'));
 sql('course_source',readFileSync('supabase/migrations/20261025160000_draft_courses_practice_flow.sql'));
 const payloads=allPayloads();
 assert.equal(payloads.length,19);
 const tag='$qa_'+randomUUID().replaceAll('-','')+'$';
 const data=payloads.map(p=>{const text=JSON.stringify(p);assert.ok(!text.includes(tag));return `select public.import_draft_course_version(${tag}${text}${tag}::jsonb);`;});
 sql('course_source','set role service_role;\n'+data.join('\n')+'\nreset role;');
 const before=JSON.parse(sql('course_source',snapshot));
 assert.equal(before.versions,19);assert.equal(before.units,351);assert.equal(before.privateKeys,351);
 assert.equal(before.privateKeysReadable,false);assert.deepEqual(before.privilegedRpcExecutable,[false,false,false]);
 // ACLs must be preserved: --no-privileges would remove the grants/revokes we test.
 const dump=docker(['exec',name,'pg_dump','-U','postgres','-d','course_source','--format=custom','--no-owner']);
 assert.ok(dump.length>0,'Empty dump');
 docker(['exec',name,'createdb','-U','postgres','course_restored']);
 docker(['exec','-i',name,'pg_restore','-U','postgres','-d','course_restored','--exit-on-error','--single-transaction','--no-owner'],dump);
 const after=JSON.parse(sql('course_restored',snapshot));assert.deepEqual(after,before);
 const visible=sql('course_restored','set role authenticated; select count(*) from public.draft_course_units; reset role;').trim().split('\n').filter(x=>/^\d+$/.test(x));
 assert.deepEqual(visible,['0'],'Unpublished material became visible');
 console.log(JSON.stringify({scope:'local PostgreSQL course fixture, data + ACL + RLS',status:'passed',snapshot:after,
  unpublishedRowsVisible:0,fullSupabaseAuthStorageRestore:false,externalServicesCalled:false},null,2));
}finally{if(started)docker(['rm','-f',name]);}
