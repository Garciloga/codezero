import type {ReactNode} from 'react';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';

export const dynamic='force-dynamic';
export const metadata={title:'Inteligencia empresarial · Garciloga',robots:{index:false,follow:false}};
export default async function IntelligenceLayout({children}:{children:ReactNode}){
 if(process.env.VERCEL_ENV==='production'&&process.env.GARCILOGA_BUSINESS_INTELLIGENCE_ENABLED!=='1')notFound();
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 return children;
}
