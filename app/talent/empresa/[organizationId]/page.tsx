import {notFound} from 'next/navigation';
import {employerAccess} from '../../../../lib/talent/employer-requests';
import EnterpriseSearch from './search';
export const dynamic='force-dynamic';
export const metadata={title:'Solicitar headhunting · Garciloga Talent',robots:{index:false,follow:false}};
export default async function EnterpriseTalentPage({params}:{params:Promise<{organizationId:string}>}){
 if(process.env.TALENT_ENABLED!=='1')notFound();
 const {organizationId}=await params;
 const ctx=await employerAccess(organizationId);
 if(!ctx)notFound();
 return <EnterpriseSearch organizationId={organizationId} organizationName={ctx.organization.name}/>;
}
