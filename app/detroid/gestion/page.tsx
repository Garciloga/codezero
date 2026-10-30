import {translatedMetadata} from '../../../lib/localization/metadata';
import {notFound,redirect} from 'next/navigation';
import {prismaManagementEnabled,corporateManagementSession,corporateTeamDecisionMapEnabled} from '../../../lib/detroid/enterprise/management-server';
import {decodeManagementRead} from '../../../lib/detroid/enterprise/management-http';
import ManagementWorkbench from '../../components/detroid/management-workbench';
import type {ManagementCommand} from '../../../lib/detroid/enterprise/management';
export const dynamic='force-dynamic';
export async function generateMetadata(){return translatedMetadata({title:'Gestión Prisma · Garciloga',robots:{index:false,follow:false}});}
export default async function ManagementPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!prismaManagementEnabled())notFound();
 const params=await searchParams,q=new URLSearchParams();for(const [key,value]of Object.entries(params)){if(typeof value!=='string')notFound();q.set(key,value);}
 const selected=q.size?decodeManagementRead(q):null;if(q.size&&(!selected||!['company','scenario','team','evaluation'].includes(selected.kind)))notFound();
 const session=await corporateManagementSession();if(!session)redirect('/login');
 const context=await session.context();if(!await session.revalidate())notFound();
 return <main className="wrap"><ManagementWorkbench teamMapEnabled={corporateTeamDecisionMapEnabled()} organizations={context.organizations} initial={selected?{organizationId:selected.organizationId,teamId:selected.teamId,resourceId:selected.resourceId,kind:selected.kind as ManagementCommand['kind']}:{}}/></main>;
}
