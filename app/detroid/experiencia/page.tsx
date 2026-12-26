import Link from 'next/link';
import LineIcon from '../../components/line-icon';
import {prismaAcademyEnabled} from '../../../lib/detroid/learning-server';
import '../../design-system/app-components.css';
import styles from './page.module.css';
import {notFound,redirect} from 'next/navigation';
import {prismaExperienceEnabled,personalDetroidSession} from '../../../lib/detroid/server';
import {readPrismaExperience} from '../../../lib/detroid/experience-reader';
import {attemptListCursor} from '../../../lib/detroid/attempt-list';
import {attemptId} from '../../../lib/detroid/http';
import {localeContext} from '../../../lib/localization/server';
import DetroidExperienceSurface from '../../components/detroid/experience/experience-surface';

export const dynamic='force-dynamic';
export const metadata={title:'Prisma · Garciloga',robots:{index:false,follow:false}};
const copy={
 es:{title:'Tu experiencia profesional',back:'Continuar simulación',choose:'Selecciona dos intentos terminados de la misma versión para comparar.',left:'Intento principal',right:'Comparar con',none:'Sin comparación',open:'Abrir experiencia',empty:'Aún no hay intentos guardados.',error:'No pudimos cargar la experiencia. Reintenta desde tus intentos.',skills:'Mis competencias',passport:'Mi pasaporte profesional',learning:'Mi formación'},
 en:{title:'Your professional experience',back:'Continue simulation',choose:'Select two completed attempts of the same version to compare.',left:'Main attempt',right:'Compare with',none:'No comparison',open:'Open experience',empty:'No saved attempts yet.',error:'We could not load the experience. Retry from your attempts.',skills:'My competencies',passport:'My professional passport',learning:'My learning'},
 pt:{title:'Sua experiência profissional',back:'Continuar simulação',choose:'Selecione duas tentativas concluídas da mesma versão para comparar.',left:'Tentativa principal',right:'Comparar com',none:'Sem comparação',open:'Abrir experiência',empty:'Ainda não há tentativas salvas.',error:'Não foi possível carregar a experiência. Tente novamente.',skills:'Minhas competências',passport:'Meu passaporte profissional',learning:'Minha formação'},
 fr:{title:'Votre expérience professionnelle',back:'Continuer la simulation',choose:'Sélectionnez deux essais terminés de la même version à comparer.',left:'Essai principal',right:'Comparer avec',none:'Sans comparaison',open:'Ouvrir l’expérience',empty:'Aucun essai enregistré.',error:'Impossible de charger l’expérience. Réessayez depuis vos essais.',skills:'Mes compétences',passport:'Mon passeport professionnel',learning:'Ma formation'},
} as const;
export default async function PrismaExperience({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!prismaExperienceEnabled())notFound();
 const params={...await searchParams};
 if(params.compare==='')delete params.compare;
 if(params.before!==undefined&&!attemptListCursor(params.before))notFound();
 if(Object.keys(params).some(key=>!['attempt','compare','before'].includes(key))||['attempt','compare'].some(key=>params[key]!==undefined&&!attemptId(params[key])))notFound();
 const session=await personalDetroidSession();if(!session)redirect('/login');
 const {locale}=await localeContext(),t=copy[locale];
 // Every record is filtered by the existing personal service, not browser claims.
 const records=await session.service.attempts(session.actor,params.before as string??null);
 let data=null,unavailable=false;
 if(params.attempt){
  try{data=await readPrismaExperience(session,{attemptId:params.attempt as string,compareId:params.compare as string|undefined,locale});}
  catch(error){if(error instanceof Error&&['NOT_FOUND','FORBIDDEN'].includes(error.message))notFound();unavailable=true;}
 }
 if(!await session.revalidate())notFound();
 return <main className={`wrap gx-page gds-app ${styles.page}`} lang={locale}>
  <header className="gx-heading"><p className="gx-eyebrow">GARCILOGA · PRISMA</p><h1>{t.title}</h1></header>
  <nav aria-label={t.title} className={styles.quickLinks}>
   {[
    {href:params.attempt?'/detroid?attempt='+encodeURIComponent(params.attempt as string):'/detroid',label:t.back,icon:'progress'},
    ...(prismaAcademyEnabled()?[{href:'/detroid/academia',label:({es:'Academia y evolución',en:'Academy and evolution',pt:'Academia e evolução',fr:'Académie et évolution'})[locale],icon:'learning'}]:[]),
    {href:'/detroid/capitulos',label:({es:'Capítulos',en:'Chapters',pt:'Capítulos',fr:'Chapitres'})[locale],icon:'learning'},
    {href:'/competencies',label:t.skills,icon:'competency'},
    {href:'/pasaporte',label:t.passport,icon:'certificate'},
    {href:'/role-training',label:t.learning,icon:'learning'},
   ].map(item=><Link prefetch={false} className={styles.quickLink} data-hz-desktop={item.href==='/detroid/academia'?'':undefined} key={item.href} href={item.href}>
    <LineIcon kind={item.icon}/><span>{item.label}</span><LineIcon kind="navigate"/>
   </Link>)}
  </nav>
  <section className={'card '+styles.compare} aria-labelledby="experience-compare">
  <h2 id="experience-compare">{({es:'Comparar intentos',en:'Compare attempts',pt:'Comparar tentativas',fr:'Comparer des essais'})[locale]}</h2>
  <p>{t.choose}</p>
  <form action="/detroid/experiencia" className={styles.form}>
   <label>{t.left}<select name="attempt" required defaultValue={params.attempt as string??''}><option value="" disabled>{t.left}</option>{records.attempts.filter(r=>r.available).map(r=><option key={r.id} value={r.id}>{r.company} · {r.createdAt.slice(0,10)} · {r.id.slice(-6)}</option>)}</select></label>
   <label>{t.right}<select name="compare" defaultValue={params.compare as string??''}><option value="">{t.none}</option>{records.attempts.filter(r=>r.available&&r.id!==params.attempt).map(r=><option key={r.id} value={r.id}>{r.company} · {r.createdAt.slice(0,10)} · {r.id.slice(-6)}</option>)}</select></label>
   <button type="submit" className="btn">{t.open}</button>
  </form>
  {records.nextCursor&&<Link className={styles.more} href={'/detroid/experiencia?'+new URLSearchParams({before:records.nextCursor,...(params.attempt?{attempt:params.attempt as string}:{}),...(params.compare?{compare:params.compare as string}:{})})}>{({es:'Más intentos',en:'More attempts',pt:'Mais tentativas',fr:'Autres essais'})[locale]}<LineIcon kind="navigate"/></Link>}
  {!records.attempts.length&&<p role="status" className={styles.empty}>{t.empty}</p>}
  </section>
  {unavailable&&<p role="alert" className={styles.error}>{t.error}</p>}
  {data&&<DetroidExperienceSurface {...data} locale={locale}/>}
 </main>;
}
