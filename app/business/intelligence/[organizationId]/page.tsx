import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function IntelligenceIndex({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId}=await params;redirect('/business/intelligence/'+encodeURIComponent(organizationId)+'/quality');
}
