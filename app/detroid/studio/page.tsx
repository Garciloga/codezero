import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {prismaManagementEnabled,corporateManagementSession} from '../../../lib/detroid/enterprise/management-server';
import {FIRST_CHAPTER} from '../../../lib/detroid/campaign';
import {orgTemplatesEnabled,studioEnabled,templatesFor,type TemplateRow} from '../../../lib/evolution/scenario-studio';
import {createServerSupabase} from '../../../lib/supabase-server';
import {localeContext} from '../../../lib/localization/server';
import {studioCopy} from '../../../lib/localization/scenario-studio';
import StudioEditor from './editor';
import styles from './page.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Scenario Studio · Garciloga',robots:{index:false,follow:false}};
export default async function StudioPage(){
 if(!studioEnabled()||!prismaManagementEnabled())notFound();
 const session=await corporateManagementSession();if(!session)redirect('/login');
 const context=await session.context();if(!await session.revalidate())notFound();
 const {locale}=await localeContext(),t=studioCopy(locale);
 // Same approved template the server registry resolves (management-server getApprovedTemplate). Rights are checked again on every save.
 const global={id:FIRST_CHAPTER.id,version:1,status:'approved' as const,scope:{kind:'global' as const},scenario:structuredClone(FIRST_CHAPTER)};
 // Organization templates via the user's session: RLS returns only those the person may edit.
 const rows=orgTemplatesEnabled()?((await (await createServerSupabase()).from('prisma_organization_templates').select('template_id,version,organization_id,scenario,active').eq('active',true).limit(200)).data??[]):[];
 const templates=context.organizations.flatMap(o=>templatesFor(o.id,[],rows as TemplateRow[])).concat([global]);
 return <main className={`wrap ${styles.page}`} lang={locale}>
  <header className={styles.hero}><p className={styles.eyebrow}>{t.eyebrow}</p><h1>{t.title}</h1><p>{t.intro}</p></header>
  <StudioEditor organizations={context.organizations} templates={templates} copy={t} orgTemplates={orgTemplatesEnabled()}/>
  <footer className={styles.footnote}><p>{t.reviewNote}</p><Link prefetch={false} href="/detroid/gestion">{t.openGestion}</Link></footer>
 </main>;
}
