import {prismaAcademyEnabled} from '../../lib/detroid/learning-server';
import OrbitPrismaPanel from '../components/detroid/orbit-prisma-panel';
import {notFound,redirect} from 'next/navigation';
import {detroidEnabled,personalDetroidSession,prismaExperienceEnabled} from '../../lib/detroid/server';
import {attemptId} from '../../lib/detroid/http';
import {presentJourney} from '../../lib/detroid/presentation-server';
import {localeContext} from '../../lib/localization/server';
import {detroidCopy} from '../../lib/localization/detroid';
import DetroidPlayer from '../components/detroid-player';
import PrismaStarterDashboard from '../components/p0/prisma-starter-dashboard';
import {accessibleChapters} from '../../lib/detroid/chapter-runtime';
import {personalStarterDashboard} from '../../lib/detroid/starter-dashboard';
export const dynamic='force-dynamic';
export const metadata={title:'Prisma · Garciloga',robots:{index:false,follow:false}};
export default async function DetroidPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!detroidEnabled())notFound();
 const params=await searchParams;
 if(Object.keys(params).some(key=>!['attempt','chapter'].includes(key))||(params.attempt!==undefined&&!attemptId(params.attempt)))notFound();
 const session=await personalDetroidSession();if(!session)redirect('/login');
 if(params.chapter!==undefined&&(typeof params.chapter!=='string'||!/^([1-9]|1[0-9]|2[0-4])$/.test(params.chapter)||params.attempt!==undefined||!accessibleChapters(session.plan,session.role).some(c=>c.chapter===Number(params.chapter))))notFound();
 const {locale}=await localeContext();
 let initial=null;
 if(params.attempt){
  try{initial=presentJourney(await session.service.journey(session.actor,params.attempt as string),locale);}
  catch(error){if(error instanceof Error&&['NOT_FOUND','FORBIDDEN'].includes(error.message))notFound();throw error;}
 }
 const submission=session.plan==='starter'&&initial?.finished?await session.service.submission(session.actor,initial.id):null;
 const dashboard=session.plan==='starter'?personalStarterDashboard(initial,submission):null;
 const [records,campaign]=await Promise.all([
  params.attempt?Promise.resolve(null):session.service.attempts(session.actor,null).catch(()=>null),
  params.attempt?Promise.resolve(null):session.campaign().catch(()=>null),
 ]);
 if(!await session.revalidate())notFound();
 return <main className="wrap" data-hz-clean="secciones">{dashboard&&<PrismaStarterDashboard locale={locale} {...dashboard} chapterHref={initial?'/detroid?attempt='+encodeURIComponent(initial.id):'/detroid'}/>}<DetroidPlayer key={session.actor.id+':'+(initial?.id??'new')} initial={initial} chapter={Number(params.chapter??1)} experienceEnabled={prismaExperienceEnabled()} locale={locale} copy={detroidCopy(locale)}/>{!params.attempt&&<OrbitPrismaPanel records={records} chapters={campaign?.chapters??null} experienceEnabled={prismaExperienceEnabled()} academyEnabled={prismaAcademyEnabled()}/>}</main>;
}

