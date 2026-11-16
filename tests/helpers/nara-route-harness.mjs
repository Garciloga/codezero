/**
 * Bundles the REAL Next route handlers (and the real lib/admin requireOwner,
 * CSRF check, bounded JSON, rate-limit wrapper, QA storage guard) with esbuild,
 * replacing only the external boundaries: the Supabase client, the cookie
 * session and `server-only`. Behaviour is driven through globalThis.__nara.
 */
import {build} from 'esbuild';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root=resolve(import.meta.dirname,'../..');
const FAKES={
  'server-only':'export {};',
  [resolve(root,'lib/supabase-server.ts')]:`
    export async function createServerSupabase(){
      const s=globalThis.__nara;
      return {auth:{getUser:async()=>s.user?{data:{user:s.user},error:null}:{data:{user:null},error:{message:'no session'}}}};
    }`,
  '@supabase/supabase-js':`
    export function createClient(url,key){
      const s=globalThis.__nara;
      s.clients.push({url,key});
      const table=name=>{
        const st={};
        const api={
          select(c){st.select=c;return api;},
          eq(col,v){st.eq={col,v};return api;},
          in(col,vals){st.in={col,vals};return api;},
          gte(){return api;},order(){return api;},limit(){return api;},
          delete(){st.del=true;return api;},
          upsert(rows){s.writes.push({name,op:'upsert',n:rows.length});return Promise.resolve({error:null});},
          single(){
            if(name==='profiles')return Promise.resolve({data:s.profiles[st.eq.v]??null,error:null});
            return Promise.resolve({data:null,error:null});
          },
          maybeSingle(){return Promise.resolve({data:null,error:null});},
          then(res,rej){
            s.reads.push({name,select:st.select});
            if(st.del)s.writes.push({name,op:'delete'});
            const rows=name==='nara_site_pages'?s.pages:[];
            return Promise.resolve({data:rows,error:null,count:rows.length}).then(res,rej);
          }
        };
        return api;
      };
      return {from:table,rpc:async(fn,args)=>{
        s.rpcs.push({fn,args});
        if(fn==='consume_api_rate_limit'){
          const key=args.p_bucket_key;
          s.buckets[key]=(s.buckets[key]||0)+1;
          return {data:{allowed:s.rateAllowed!==false&&(!key.startsWith('nara-feedback-answer:')||s.buckets[key]<=args.p_limit),count:s.buckets[key],limit:args.p_limit,retry_after_seconds:60},error:null};
        }
        if(fn==='nara_site_search')return s.searchError?{data:null,error:{message:'x'}}:{data:s.searchRows,error:null};
        if(fn==='nara_record_unanswered'||fn==='nara_record_vote')return {data:null,error:s.memoryError?{message:'x'}:null};
        return {data:null,error:{message:'unknown rpc'}};
      }};
    }`
};

let cache;
export async function loadRoutes(){
  if(cache)return cache;
  const dir=await mkdtemp(join(tmpdir(),'nara-routes-'));
  const plugin={name:'fakes',setup(b){
    b.onResolve({filter:/.*/},async args=>{
      if(args.path==='server-only'||args.path==='@supabase/supabase-js')return {path:args.path,namespace:'fake'};
      if(args.path.includes('supabase-server')&&args.path.startsWith('.'))
        return {path:resolve(root,'lib/supabase-server.ts'),namespace:'fake'};
    });
    b.onLoad({filter:/.*/,namespace:'fake'},args=>({contents:FAKES[args.path],loader:'js',resolveDir:root}));
  }};
  const out={};
  for(const [name,entry] of Object.entries({
    admin:'app/api/admin/nara-site-brain/route.ts',
    query:'app/api/nara/conocimiento/route.ts',
    feedback:'app/api/nara/conocimiento/feedback/route.ts'})){
    const outfile=join(dir,name+'.mjs');
    await build({entryPoints:[resolve(root,entry)],outfile,bundle:true,format:'esm',platform:'node',
      logLevel:'silent',plugins:[plugin],target:'node22'});
    out[name]=await import(pathToFileURL(outfile).href);
  }
  return cache=out;
}

export const QA_ENV={
  GARCILOGA_NARA_SITE_BRAIN_ENABLED:'1',VERCEL_ENV:'preview',
  NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'p'.repeat(32),SUPABASE_SECRET_KEY:'s'.repeat(32)
};
export function setup({env=QA_ENV,user=null,profiles={},pages=[],searchRows=[],rateAllowed=true,searchError=false,memoryError=false}={}){
  for(const k of Object.keys(process.env))if(k.startsWith('GARCILOGA_NARA')||k==='VERCEL_ENV'||k.startsWith('NEXT_PUBLIC_SUPABASE')||k==='SUPABASE_SECRET_KEY')delete process.env[k];
  Object.assign(process.env,env);
  globalThis.__nara={user,profiles,pages,searchRows,rateAllowed,searchError,memoryError,buckets:{},clients:[],writes:[],reads:[],rpcs:[]};
  return globalThis.__nara;
}
export const req=(path,{method='POST',body,origin='https://preview.example',headers={}}={})=>{
  const url='https://preview.example'+path;
  const h={...headers};
  if(origin)h.origin=origin;
  if(body!==undefined)h['content-type']='application/json';
  return new Request(url,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body)});
};
