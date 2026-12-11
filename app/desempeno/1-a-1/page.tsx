import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {perfContext} from '../../../lib/perf/context';
import {performanceReviewsEnabled} from '../../../lib/perf/feature';
import {growthAdvancedEnabled} from '../../../lib/growth-suite/advanced-feature';
import {localeContext} from '../../../lib/localization/server';
import {performanceText} from '../../../lib/perf/i18n';
import OneOnOnes from '../../teams/[organizationId]/one-on-ones/meeting-page';
import OneOnOneDraft from '../../one-on-one/draft';
import s from '../desempeno.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Performance · One-on-One | Garciloga',robots:{index:false,follow:false}};
export default async function PerformanceOneOnOne({searchParams}:{searchParams:Promise<{empresa?:string;done?:string;error?:string}>}){
 if(!performanceReviewsEnabled())notFound();
 const q=await searchParams;
 const ctx=await perfContext(q.empresa);if(!ctx)redirect('/login');
 const org=ctx.current.organization_id;
 const {locale}=await localeContext();const t=(v:string)=>performanceText(locale,v);
 return <>
  <main className={s.page}>
   <header className={s.hero}><p className={s.eyebrow}>Performance</p><h1>{t('Reuniones 1:1')}</h1><p className={s.lead}>{t('Prepara tu agenda privada y da seguimiento a las conversaciones con tu líder o colaboradores.')}</p><Link className={s.btnGhost} href={'/desempeno?empresa='+encodeURIComponent(org)}>← Performance</Link></header>
   <OneOnOneDraft locale={locale}/>
   {!growthAdvancedEnabled()&&<p className={s.muted}>{t('La programación de reuniones todavía no está habilitada. Puedes preparar tu agenda privada.')}</p>}
  </main>
  {growthAdvancedEnabled()&&<OneOnOnes params={Promise.resolve({organizationId:org})} searchParams={Promise.resolve({done:q.done,error:q.error})} performance/>}
 </>;
}
