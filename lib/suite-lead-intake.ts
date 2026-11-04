import {createHmac} from 'node:crypto';
import {boundedForm} from './bounded-form.ts';
import {validFormToken} from './talent/commercial/intake.ts';
export type SuiteLead={company:string;name:string;email:string;solution:string;origin:string};
export function parseSuiteLead(form:FormData):SuiteLead|null{
 if([...new Set(form.keys())].some(k=>form.getAll(k).length!==1||typeof form.get(k)!=='string')||form.get('website'))return null;
 const text=(k:string)=>String(form.get(k)??'').trim(),company=text('company'),name=text('name'),email=text('email').toLowerCase(),solution=text('solution'),origin=text('source');
 if(company.length<2||company.length>160||name.length<2||name.length>120||email.length>200||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\u0000-\u001f\u007f]/.test(company+name+email)||!['development','decisions','teams','intelligence','career','talent','suite'].includes(solution)||!['contact','demo','quote'].includes(origin)||text('consent')!=='yes')return null;
 return {company,name,email,solution,origin};
}
export async function suiteLeadIntake(req:Request,deps:{secret?:string;origin?:string;consume:(key:string,limit:number)=>Promise<boolean>;save:(lead:SuiteLead,key:string)=>Promise<void>;now?:number}){
 const headers={'Cache-Control':'no-store'};
 const reply=(status:number,code:string)=>Response.json({code},{status,headers});
 if(!deps.secret||deps.secret.length<32||!deps.origin)return reply(503,'unavailable');
 if(req.headers.get('origin')!==deps.origin||req.headers.get('sec-fetch-site')==='cross-site')return reply(403,'forbidden');
 let form:FormData;try{form=await boundedForm(req,8000);}catch{return reply(413,'invalid');}
 const lead=parseSuiteLead(form),token=String(form.get('token')??'');
 if(!lead||!validFormToken(token,deps.secret,deps.now??Date.now()))return reply(422,'invalid');
 const hash=(value:string)=>createHmac('sha256',deps.secret!).update(value).digest('hex');
 try{
  if(!await deps.consume('suite-leads:global',100)||!await deps.consume('suite-leads:'+hash(lead.email),10))return reply(429,'rate');
  await deps.save(lead,hash(token));return reply(201,'saved');
 }catch{return reply(503,'unavailable');}
}
