import LocalizedServer from "../../components/localization/server";
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../lib/supabase-server';
import {loadBIReport,parseBIQuery,BIRequestError} from '../../../lib/business-intelligence/source';
import BIDashboard from './bi-dashboard';

export const dynamic='force-dynamic';

export default async function BusinessIntelligencePage({
 params,searchParams
}:{
 params:Promise<{organizationId:string}>;
 searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
 const {organizationId}=await params;
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 let query;
 try{query=parseBIQuery(await searchParams);}
 catch{return notFound();}
 try{
  const {report,organizationName}=await loadBIReport(organizationId,query);
  const {observations: _serverOnlyRows,...summary}=report;
  return <LocalizedServer><BIDashboard report={summary} organizationName={organizationName}/></LocalizedServer>;
 }catch(error){
  if(error instanceof BIRequestError){
   if(error.status===404||error.status===400)return notFound();
   return <LocalizedServer><main className="wrap" style={{paddingBlock:32}}><h1>Business Intelligence</h1>
    <p role="alert">Los indicadores reales no están disponibles. No se han sustituido por cifras simuladas.</p>
    <p>Código de diagnóstico: <code>{error.code}</code></p>
    <a href={'/bi/'+organizationId+'?mode=simulated'}>Abrir demostración identificada como simulada</a>
   </main></LocalizedServer>;
  }
  throw error;
 }
}
