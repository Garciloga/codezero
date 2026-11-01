import type {ReactNode} from 'react';
import {redirect} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';

export const dynamic='force-dynamic';
export const metadata={title:'Business Operations · Garciloga',robots:{index:false,follow:false}};

export default async function OpsLayout({children}:{children:ReactNode}){
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 return children;
}
