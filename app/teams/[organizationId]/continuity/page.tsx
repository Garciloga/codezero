import {notFound} from 'next/navigation';
import Link from 'next/link';
import {clientScope,clientRpc} from '../../../../lib/client-core-server';
import ClientCorePanel,{type ClientDetail} from '../../../components/client-core-panel';
import LocalizedContent from '../../../components/localization/server';
import '../project-workspace.css';
export default async function Continuity({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string}>}){
 const {organizationId}=await params,scope=await clientScope(organizationId);if(!scope)notFound();
 const data=await clientRpc('client_core_detail',{p_actor:scope.user.id,p_org:organizationId}) as ClientDetail;
 return <LocalizedContent><main className="wrap team-client-continuity"><header className="continuity-intro"><div><p className="gx-eyebrow">Empresa · Continuidad</p><p>Cuenta, integrantes, procedimientos y solicitudes de datos en un mismo expediente.</p></div><Link href={'/teams/'+organizationId}>Volver al equipo</Link></header><ClientCorePanel data={data} result={(await searchParams).result}/></main></LocalizedContent>;
}
