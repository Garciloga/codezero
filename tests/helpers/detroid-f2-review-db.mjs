import {readFile} from 'node:fs/promises';
import {academicDatabase,owner,reviewer} from './detroid-academic-db.mjs';
export const learnerSession='66666666-6666-4666-8666-666666666666';
export const reviewerSession='88888888-8888-4888-8888-888888888888';
export async function reviewDatabase(){
 const db=await academicDatabase();
 try{
  await db.exec(`reset role;create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);
   create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
   insert into auth.users(id) values('${owner}'),('${reviewer}');
   insert into auth.sessions values('${learnerSession}','${owner}',null),('${reviewerSession}','${reviewer}',null);`);
  for(const name of ['detroid_human_review','detroid_academic_lifecycle','detroid_session_dispatch'])await db.exec(await readFile(new URL(`../../supabase/local_qa_drafts/${name}.DRAFT.sql`,import.meta.url),'utf8'));
  await db.exec('set role service_role');return db;
 }catch(error){await db.close();throw error;}
}
export function dispatchClient(db,actor,session){return {async rpc(name,args){
 if(name!=='detroid_session_dispatch')throw Error('UNBOUND_RPC');
 try{return {data:(await db.query('select public.detroid_session_dispatch($1,$2,$3,$4) result',[actor,session,args.p_operation,args.p_args])).rows[0].result,error:null};}
 catch(error){return {data:null,error:{code:error.code,message:error.message}};}
}};}
