import Link from 'next/link';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {personalPortfolioData} from '../../lib/portfolio-server';
import {localeContext} from '../../lib/localization/server';
import {POSITION_PROGRAMS} from '../../lib/position-curriculum';
import styles from '../suite-desarrollo/suite.module.css';
import {growthAdvancedEnabled} from '../../lib/growth-suite/advanced-feature';
export const dynamic='force-dynamic';
export const metadata={title:'ProjectProof | Garciloga',robots:{index:false,follow:false}};
const copy={
 es:{title:'ProjectProof · proyectos con evidencia',intro:'Revisa tus proyectos formativos validados. Solo se consideran entregables personales previamente aprobados.',completed:'Proyectos con evidencia revisada',published:'Portafolio y consentimiento',find:'Explorar proyectos del catálogo',no:'Aún no tienes proyectos personales aprobados. Puedes practicar y entregar proyectos desde tus rutas.',notice:'ProjectProof no certifica trabajo para una empresa ni convierte proyectos en públicos. Tú decides qué evidencias publicar en tu portafolio.',back:'Volver a los diez módulos'},
 en:{title:'ProjectProof · evidence-backed projects',intro:'Review your independently approved personal project evidence.',completed:'Reviewed project evidence',published:'Portfolio and consent',find:'Explore learning projects',no:'No personal projects have been approved yet. Try and submit projects through your learning routes.',notice:'ProjectProof does not certify employer work or make projects public. You control any portfolio publication.',back:'Back to ten modules'},
 pt:{title:'ProjectProof · projetos com evidências',intro:'Consulte projetos pessoais com evidência aprovada.',completed:'Projetos revisados',published:'Portfólio e consentimento',find:'Explorar projetos',no:'Ainda não há projetos pessoais aprovados. Envie trabalhos nas trilhas.',notice:'ProjectProof não certifica trabalho empresarial nem publica seus projetos automaticamente.',back:'Voltar aos dez módulos'},
 fr:{title:'ProjectProof · projets et preuves',intro:'Consultez les preuves approuvées de vos projets personnels.',completed:'Projets vérifiés',published:'Portfolio et consentement',find:'Explorer les projets',no:'Aucun projet personnel approuvé. Soumettez des projets via vos parcours.',notice:'ProjectProof ne certifie pas le travail en entreprise et ne publie aucun projet automatiquement.',back:'Retour aux dix modules'}
} as const;
export default async function ProjectProofPage(){
 const user=await accountNavigation();if(!user)redirect('/login');if(user.profile?.status!=='active')redirect('/profile');
 const {locale}=await localeContext(),t=copy[locale];
 const org=user.organization?.organization_id??null;
 const manage=org&&['owner','admin','manager','supervisor'].includes(user.organization?.role??'');
 let portfolio:Awaited<ReturnType<typeof personalPortfolioData>>=null,failed=false;
 try{portfolio=await personalPortfolioData(user.user.id);if(!portfolio)failed=true;}catch{failed=true;}
 const keys=new Map<string,{title:string;position:string}>(Object.values(POSITION_PROGRAMS).flatMap(p=>p.projects.map(item=>[item.key,{title:item.title[locale]??item.title.es,position:p.title}] as const)));
 const projectEvidence=portfolio?.evidence.filter(e=>e.kind==='project'||e.kind==='capstone')??[];
 return <main className={'wrap '+styles.page}>
  <header className={styles.hero}><span className={styles.eyebrow}>PROJECTPROOF · GARCILOGA</span><h1>{t.title}</h1><p>{t.intro}</p><Link href="/suite-desarrollo" prefetch={false}>{t.back} →</Link></header>
  {failed?<section className={styles.panel} role="alert">No fue posible consultar el historial autorizado.</section>:
   <section className={styles.panel}><h2>{t.completed}: {projectEvidence.length}</h2>
    {projectEvidence.length?<ul className={styles.focus}>{projectEvidence.slice(0,40).map(e=><li key={e.id}><strong>{keys.get(e.activity_key)?.title??e.activity_key}</strong><small>{keys.get(e.activity_key)?.position??''} · {new Intl.DateTimeFormat({es:'es-MX',en:'en-US',pt:'pt-BR',fr:'fr-FR'}[locale],{dateStyle:'medium',timeZone:'UTC'}).format(new Date(e.observed_at))}</small></li>)}</ul>:<p className={styles.muted}>{t.no}</p>}
   </section>}
  {org&&growthAdvancedEnabled()&&<nav className={styles.actions}><Link href={'/teams/'+org+'/enterprise-projects'} prefetch={false}>Mis proyectos empresariales y revisiones →</Link></nav>}
  <nav className={styles.actions}><Link href="/portfolio" prefetch={false}>{t.published}</Link><Link href="/positions" prefetch={false}>{t.find}</Link>{manage&&<Link href={'/teams/'+org+'/project-proof'} prefetch={false}>ProjectProof · equipo →</Link>}</nav>
  <p className={styles.footnote}>{t.notice}</p>
 </main>;
}
