import {notFound} from 'next/navigation';
import {requireTalent} from '../../../../lib/talent/server/authz';
import {operationsEnabled} from '../../../../lib/talent/operations/workspace';
import EnterpriseSearch from './search';
import TalentNavigation from '../../../components/talent-navigation';
export const dynamic='force-dynamic';
export const metadata={title:'Explorar y solicitar talento · Garciloga',robots:{index:false,follow:false}};
export default async function EnterpriseTalentPage({params}:{params:Promise<{organizationId:string}>}){
 if(!operationsEnabled())notFound();
 const {organizationId}=await params;
 const ctx=await requireTalent(organizationId,'vacancies.read','talent.pipeline').catch(()=>notFound());
 return <><TalentNavigation org={organizationId} role={ctx.role} flags={ctx.flags}/><EnterpriseSearch organizationId={organizationId} canRequest={ctx.role==='owner'||ctx.role==='recruiter'}/></>;
}
