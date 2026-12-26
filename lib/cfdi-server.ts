import 'server-only';
import {satExpression,satStatusFromResponse,facturamaPayload,UUID_PATTERN,type Issuer,type buildCfdiDraft} from './cfdi';
const SAT_URL='https://consultaqr.facturaelectronica.sat.gob.mx/ConsultaCFDIService.svc';
/** Public SAT status service. Any transport or parsing failure is reported as «error», never as «vigente». */
export async function querySatStatus(r:{issuer_rfc:string;receiver_rfc:string;total_cents:number;fiscal_uuid:string},fetcher:typeof fetch=fetch){
 const body=`<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tem="http://tempuri.org/"><soapenv:Header/><soapenv:Body><tem:Consulta><tem:expresionImpresa><![CDATA[${satExpression(r)}]]></tem:expresionImpresa></tem:Consulta></soapenv:Body></soapenv:Envelope>`;
 try{
  const res=await fetcher(SAT_URL,{method:'POST',headers:{'Content-Type':'text/xml; charset=utf-8',SOAPAction:'http://tempuri.org/IConsultaCFDIService/Consulta'},body,signal:AbortSignal.timeout(10000)});
  if(!res.ok)return 'error' as const;const text=await res.text();return text.length>100000?'error' as const:satStatusFromResponse(text);
 }catch{return 'error' as const;}
}
export type PacConfig={provider:'facturama';base:string;user:string;password:string};
/** Stamping requires explicit activation and credentials; sandbox is the default environment. */
export function pacConfig(env:Record<string,string|undefined>=process.env):PacConfig|null{
 if(env.GARCILOGA_CFDI_STAMPING!=='1'||env.CFDI_PAC_PROVIDER!=='facturama'||!env.CFDI_PAC_USER||!env.CFDI_PAC_PASSWORD)return null;
 return {provider:'facturama',base:env.CFDI_PAC_ENV==='production'?'https://api.facturama.mx':'https://apisandbox.facturama.mx',user:env.CFDI_PAC_USER,password:env.CFDI_PAC_PASSWORD};
}
export type StampResult={ok:true;fiscal_uuid:string;reference:string}|{ok:false;uncertain:boolean;error:string};
export async function stampWithPac(config:PacConfig,issuer:Issuer,draft:ReturnType<typeof buildCfdiDraft>,fetcher:typeof fetch=fetch):Promise<StampResult>{
 let res:Response;
 try{res=await fetcher(config.base+'/3/cfdis',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(config.user+':'+config.password).toString('base64'),'Content-Type':'application/json'},body:JSON.stringify(facturamaPayload(issuer,draft)),signal:AbortSignal.timeout(20000)});}
 // A timeout may hide a CFDI that was stamped: it must be checked in the PAC portal before retrying.
 catch{return {ok:false,uncertain:true,error:'UNCERTAIN_PAC_RESULT'};}
 let json:unknown=null;try{json=await res.json();}catch{}
 if(!res.ok){const message=typeof (json as {Message?:unknown})?.Message==='string'?String((json as {Message:string}).Message):'HTTP_'+res.status;return {ok:false,uncertain:res.status>=500,error:message.replace(/[\r\n]+/g,' ').slice(0,200)};}
 const data=json as {Id?:unknown;Complement?:{TaxStamp?:{Uuid?:unknown}}};const uuid=String(data?.Complement?.TaxStamp?.Uuid??'').toLowerCase();
 if(!UUID_PATTERN.test(uuid)||typeof data?.Id!=='string')return {ok:false,uncertain:true,error:'UNCERTAIN_PAC_RESPONSE'};
 return {ok:true,fiscal_uuid:uuid,reference:data.Id};
}
