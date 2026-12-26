import type {ReactNode} from 'react';
import {redirect,notFound} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';

export const dynamic='force-dynamic';
export const metadata={title:'Business Operations · Garciloga',robots:{index:false,follow:false}};

export default async function OpsLayout({children}:{children:ReactNode}){
 if(process.env.VERCEL_ENV==='production'&&process.env.GARCILOGA_BUSINESS_OPERATIONS_ENABLED!=='1')notFound();
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 return children;
}
