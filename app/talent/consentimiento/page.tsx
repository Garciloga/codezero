import {notFound} from 'next/navigation';
import ConsentPanel from './panel';
export const dynamic='force-dynamic';
export const metadata={title:'Consentimiento privado · Garciloga Talent',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function PrivateTalentConsent({searchParams}:{searchParams:Promise<{token?:string}>}){
 const {token}=await searchParams;
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(token))notFound();
 return <ConsentPanel token={token}/>;
}
