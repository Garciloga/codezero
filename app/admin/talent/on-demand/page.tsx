import {notFound} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import {requireOwner} from '../../../../lib/admin';
import AdminTalentOnDemand from './workbench';
export const dynamic='force-dynamic';
export const metadata={title:'Operación Talent On Demand · Garciloga',robots:{index:false,follow:false}};
export default async function TalentOnDemandOwner(){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')notFound();
 const {data:{user}}=await getServerUser();
 if(!user?.email_confirmed_at)notFound();
 try{await requireOwner(user.id);}catch{notFound();}
 return <AdminTalentOnDemand/>;
}