import {notFound} from 'next/navigation';
import Link from 'next/link';
import {clientOperator,clientRpc} from '../../../../lib/client-core-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import ClientCorePanel,{type ClientDetail} from '../../../components/client-core-panel';
import LocalizedContent from '../../../components/localization/server';
import styles from '../clients.module.css';
export default async function Client({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string}>}){
 const staff=await clientOperator(),{organizationId}=await params;if(!staff||!isUuid(organizationId))notFound();
 const data=await clientRpc('client_core_detail',{p_actor:staff.user.id,p_org:organizationId}) as ClientDetail;
 return <LocalizedContent><main className={`wrap ${styles.page}`}><Link href="/admin/clients">Todos los clientes</Link><ClientCorePanel data={data} operator result={(await searchParams).result}/></main></LocalizedContent>;
}
