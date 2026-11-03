// Real handlers/services and SQL; only Auth session, SDK transport and rate-limit transport are fixtures.
import {AsyncLocalStorage} from 'node:async_hooks';
import {mkdtempSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {integratedFixture,users,ORG_A} from './talent-integrated.mjs';
export async function integratedHttpFixture(){
 const f=await integratedFixture(),context=new AsyncLocalStorage();
 let tail=Promise.resolve();
 const scoped=(actor,sql,args,role)=>{
  const result=tail.then(()=>f.as(actor,sql,args,role));tail=result.catch(()=>{});return result;
 };
 const current=()=>context.getStore();
 function client(admin=false){
  const actor=current();
  const role=admin?'service_role':'authenticated';
  const query=(sql,args)=>scoped(admin?null:actor,sql,args,role);
  const ident=s=>{if(!/^[a-z0-9_]+$/.test(s))throw Error('Unsafe fixture identifier');return s;};
  function from(table,schema='public'){
   ident(table);ident(schema);let cols='*',filters=[],mode='select',value,one=false,maybe=false,ordering=[],offset=0,limit=10000;
   const q={
    select(c='*'){if(!/^[a-z0-9_,*]+$/.test(c))throw Error('Unsupported fixture select '+c);cols=c;return q;},
    eq(k,v){filters.push([ident(k),'eq',v]);return q;},in(k,v){filters.push([ident(k),'in',v]);return q;},
    order(k,{ascending=true}={}){ordering.push(ident(k)+(ascending?' asc':' desc'));return q;},
    range(a,b){offset=a;limit=b-a+1;return q;},limit(n){limit=n;return q;},
    insert(v){mode='insert';value=v;return q;},update(v){mode='update';value=v;return q;},delete(){mode='delete';return q;},
    single(){one=true;return q;},maybeSingle(){maybe=true;return q;},
    async then(yes,no){
     try{
      const args=[],param=v=>{args.push(v);return '$'+args.length;};let sql;
      if(mode==='insert'){
       const values=Array.isArray(value)?value:[value],keys=Object.keys(values[0]).map(ident);
       sql=`insert into ${schema}.${table}(${keys.join(',')}) values${values.map(row=>'('+keys.map(k=>param(row[k])).join(',')+')').join(',')}`;
      }else{
       sql=mode==='select'?`select ${cols} from ${schema}.${table}`:mode==='delete'?`delete from ${schema}.${table}`:`update ${schema}.${table} set ${Object.entries(value).map(([k,v])=>ident(k)+'='+param(v)).join(',')}`;
       if(filters.length)sql+=' where '+filters.map(([k,op,v])=>op==='eq'?k+'='+param(v):v.length?k+' in('+v.map(param).join(',')+')':'false').join(' and ');
      }
      sql+=mode==='select'?(ordering.length?' order by '+ordering.join(','):'')+` limit ${Number(limit)} offset ${Number(offset)}`:' returning '+cols;
      const r=await query(sql,args);
      return yes(one&&r.rows.length!==1?{data:null,error:{message:'TALENT_NOT_FOUND'}}:{data:one||maybe?r.rows[0]??null:r.rows,error:null});
     }catch(e){return yes({data:null,error:{message:e.message,code:e.code}});}
    },
   };return q;
  }
  return {from,schema:s=>({from:t=>from(t,s)}),async rpc(name,args){
   try{
    ident(name);const names=Object.keys(args),r=await query('select public.'+name+'('+names.map((key,i)=>ident(key)+'=> $'+(i+1)).join(',')+') r',names.map(k=>args[k]));
    return {data:r.rows[0].r,error:null};
   }catch(e){return {data:null,error:{message:e.message,code:e.code}};}
  }};
 }
 const provider={client,async user(){const actor=current();if(!actor)return null;return (await scoped(null,'select id,email,email_confirmed_at from auth.users where id=$1',[actor],'service_role')).rows[0]??null;}};
 globalThis.__talentIntegrationHttp=provider;
 const folder=mkdtempSync(join(tmpdir(),'talent-integrated-http-'));symlinkSync(resolve('node_modules'),join(folder,'node_modules'),'dir');
 const mocks={
  'server-only':'export {};',
  'supabase-server':'export async function getServerUser(){return {data:{user:await globalThis.__talentIntegrationHttp.user()}}} export async function createServerSupabase(){return globalThis.__talentIntegrationHttp.client(false)}',
  'admin':'export function createAdminSupabase(){return globalThis.__talentIntegrationHttp.client(true)}',
  'rate-limit':'export async function consumeRateLimit(){return {allowed:true}}',
 };
 const entry=`export * as candidate from './app/api/talent/candidate/[organizationId]/route.ts';
 export * as hiring from './app/api/talent/[organizationId]/hiring/route.ts';
 export * as finance from './app/api/talent/finance/route.ts';
 export * as invitation from './app/api/talent/invitation/route.ts';
 export * as portal from './lib/talent/candidate/server.ts';
 export * as assessment from './lib/talent/assessment/server.ts';
 export * as integration from './lib/talent/integration/server.ts';`;
 await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'ts'},outfile:join(folder,'handlers.mjs'),bundle:true,platform:'node',format:'esm',packages:'external',plugins:[{name:'fixture-transport',setup(b){
  b.onResolve({filter:/.*/},args=>{if(args.path==='next/server')return {path:'next/server.js',external:true};const name=args.path.replace(/\.ts$/,'').split('/').at(-1);if(name in mocks)return {path:name,namespace:'fixture'};});
  b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:mocks[args.path],loader:'js'}));
 }}]});
 const source=await import(pathToFileURL(join(folder,'handlers.mjs'))).catch(async error=>{await f.close();rmSync(folder,{recursive:true,force:true});throw error;});
 const env={TALENT_ENABLED:'1',TALENT_HIRING_ENABLED:'1',TALENT_INTEGRATION_ENABLED:'1',TALENT_INTEGRATION_SCHEMA_APPROVED:'1.2.0',TALENT_NETWORK_ENABLED:'1',TALENT_POSTHIRE_ENABLED:'1',TALENT_CONTACT_PEPPER:'qa-only-integration-pepper-not-a-real-secret',TALENT_NETWORK_INVITATION_SECRET:'qa-only-integration-invitation-signing-secret',CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co'};
 const before=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 async function asUser(actor,fn){return context.run(actor,fn);}
 async function request(kind,actor,{method='GET',body,form,org=ORG_A,origin='http://localhost',query=''}={}){
  const path=kind==='finance'?'/api/talent/finance'+(query||'?organization='+org):kind==='invitation'?'/api/talent/invitation':kind==='candidate'?'/api/talent/candidate/'+org:'/api/talent/'+org+'/hiring';
  const headers={origin};if(body)headers['content-type']='application/json';
  const req=new Request('http://localhost'+path,{method,headers,...(body?{body:JSON.stringify(body)}:form?{body:form}:{})});
  return asUser(actor,()=>source[kind][method](req,{params:Promise.resolve({organizationId:org})}));
 }
 return {...f,source,asUser,request,async close(){await tail;await f.close();rmSync(folder,{recursive:true,force:true});for(const [k,v] of Object.entries(before))if(v===undefined)delete process.env[k];else process.env[k]=v;delete globalThis.__talentIntegrationHttp;}};
}
