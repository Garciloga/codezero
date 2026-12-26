// Inicia sesión en Supabase QA con cuentas sintéticas y guarda sesiones de Playwright. NUNCA contra producción.
// Uso: BUSINESS_OPS_QA_ACCOUNTS=/ruta/fuera/del/repo.json node --env-file=.env.local scripts/qa/business-ops-sessions.mjs <carpeta> <url de la app>
// El JSON (fuera del repositorio) es [{"name":"lead","email":"…@example.invalid","password":"…"}]. No se imprimen credenciales.
import fs from 'node:fs';import path from 'node:path';
import {createServerClient} from '@supabase/ssr';
const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,[,,dir,app]=process.argv;
if(!/^https:\/\/lfbviwinvgcydgcpfezp\.supabase\.co\/?$/.test(url??''))throw Error('Sólo se permite Supabase QA');
if(!dir||!app||path.resolve(dir).startsWith(process.cwd()+path.sep))throw Error('Indica una carpeta fuera del repositorio y la URL de la app');
fs.mkdirSync(dir,{recursive:true,mode:0o700});
for(const account of JSON.parse(fs.readFileSync(process.env.BUSINESS_OPS_QA_ACCOUNTS,'utf8'))){
 if(!account.email.endsWith('@example.invalid'))throw Error('Sólo cuentas sintéticas @example.invalid');
 const jar=new Map();
 const db=createServerClient(url,key,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:list=>list.forEach(c=>jar.set(c.name,c.value))}});
 const {data,error}=await db.auth.signInWithPassword({email:account.email,password:account.password});
 if(error)throw Error(account.name+': '+(error.code??error.message));
 const cookies=[...jar].filter(([,v])=>v).map(([name,value])=>({name,value,domain:new URL(app).hostname,path:'/',expires:Math.floor(Date.now()/1000)+86400,httpOnly:false,secure:false,sameSite:'Lax'}));
 fs.writeFileSync(path.join(dir,account.name+'.json'),JSON.stringify({cookies,origins:[]}),{mode:0o600});
 console.log('sesión lista:',account.name,data.user.id);
}
