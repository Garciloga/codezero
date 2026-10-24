import {notFound} from 'next/navigation';
import Link from 'next/link';
import {clientScope,clientRpc} from '../../../../lib/client-core-server';
import ClientCorePanel,{type ClientDetail} from '../../../components/client-core-panel';
import LocalizedContent from '../../../components/localization/server';
export default async function Continuity({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string}>}){
 const {organizationId}=await params,scope=await clientScope(organizationId);if(!scope)notFound();
 const data=await clientRpc('client_core_detail',{p_actor:scope.user.id,p_org:organizationId}) as ClientDetail;
 return <LocalizedContent><main className="wrap"><Link href={'/teams/'+organizationId}>Equipo</Link><ClientCorePanel data={data} result={(await searchParams).result}/></main></LocalizedContent>;
}
