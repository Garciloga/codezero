import {notFound} from 'next/navigation';
import {requireTalent} from '../../../../lib/talent/server/authz';
import {operationsEnabled} from '../../../../lib/talent/operations/workspace';
import {uuid} from '../../../../lib/talent/operations/domain';
import OperationsPanel from '../panel';
import TalentNavigation from '../../../components/talent-navigation';
export default async function OperationsPage({params}:{params:Promise<{organizationId:string}>}){
 if(!operationsEnabled())notFound();
 const {organizationId}=await params;
 const ctx=await (async()=>{try{uuid(organizationId);return await requireTalent(organizationId,'vacancies.read','talent.pipeline');}catch{notFound();}})();
 return <><TalentNavigation org={organizationId} role={ctx.role} flags={ctx.flags}/><OperationsPanel organizationId={organizationId}/></>;
}
