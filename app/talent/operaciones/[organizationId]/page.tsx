import {notFound} from 'next/navigation';
import {requireTalent} from '../../../../lib/talent/server/authz';
import {operationsEnabled} from '../../../../lib/talent/operations/workspace';
import {uuid} from '../../../../lib/talent/operations/domain';
import OperationsPanel from '../panel';
export default async function OperationsPage({params}:{params:Promise<{organizationId:string}>}){
 if(!operationsEnabled())notFound();
 const {organizationId}=await params;
 try{uuid(organizationId);await requireTalent(organizationId,'vacancies.read','talent.pipeline');}catch{notFound();}
 return <OperationsPanel organizationId={organizationId}/>;
}
