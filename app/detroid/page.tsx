import {notFound,redirect} from 'next/navigation';
import {detroidEnabled,personalDetroidSession,prismaExperienceEnabled} from '../../lib/detroid/server';
import {attemptId} from '../../lib/detroid/http';
import {presentJourney} from '../../lib/detroid/presentation-server';
import {localeContext} from '../../lib/localization/server';
import {detroidCopy} from '../../lib/localization/detroid';
import DetroidPlayer from '../components/detroid-player';
export const dynamic='force-dynamic';
export const metadata={title:'Prisma · Garciloga',robots:{index:false,follow:false}};
export default async function DetroidPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!detroidEnabled())notFound();
 const params=await searchParams;
 if(Object.keys(params).some(key=>key!=='attempt')||(params.attempt!==undefined&&!attemptId(params.attempt)))notFound();
 const session=await personalDetroidSession();if(!session)redirect('/login');
 const {locale}=await localeContext();
 let initial=null;
 if(params.attempt){
  try{initial=presentJourney(await session.service.journey(session.actor,params.attempt as string),locale);}
  catch(error){if(error instanceof Error&&['NOT_FOUND','FORBIDDEN'].includes(error.message))notFound();throw error;}
 }
 return <main className="wrap"><DetroidPlayer key={session.actor.id+':'+(initial?.id??'new')} initial={initial} experienceEnabled={prismaExperienceEnabled()} locale={locale} copy={detroidCopy(locale)}/></main>;
}
