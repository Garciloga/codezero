import LocalizedServer from "../../components/localization/server";
import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
import {accountNavigation} from '../../../lib/organization-server';
import NaraKnowledgeChat from '../../components/nara-knowledge-chat';
import {businessModuleReleased} from '../../../lib/business-operations/release';
import {opsContext} from '../../../lib/business-operations/server';
import {opsTranslator} from '../../../lib/business-operations/i18n';
import {createServerSupabase} from '../../../lib/supabase-server';
import {localeContext} from '../../../lib/localization/server';
import styles from './site-brain.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Nara · Conocimiento Garciloga',robots:{index:false,follow:false}};

/** Empresas de la persona con Operations habilitado: ahí se pregunta por Knowledge. Esta página sigue siendo sólo pública. */
async function knowledgeCompanies(){
  if(!businessModuleReleased('operations'))return [];
  const db=await createServerSupabase();
  const {data:{user}}=await db.auth.getUser();
  if(!user)return [];
  const {data}=await db.from('organization_memberships').select('organization_id').eq('user_id',user.id).eq('active',true).limit(10);
  const contexts=await Promise.all((data??[]).map(row=>opsContext(row.organization_id).catch(()=>null)));
  return contexts.flatMap(c=>c?[{id:c.ctx.organizationId,name:c.companyName}]:[]);
}

export default async function GarcilogaKnowledgePage(){
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1')notFound();
  const account=await accountNavigation();
  if(!account)redirect('/login');
  const [companies,{locale}]=await Promise.all([knowledgeCompanies(),localeContext()]);
  const t=opsTranslator(locale);
  return <LocalizedServer><main className={`wrap ${styles.page}`}>
    <header className={styles.hero}>
      <p className={styles.eyebrow}>GARCILOGA · NARA NATIVE</p>
      <h1>Conocimiento Garciloga</h1>
      <p>Respuestas basadas exclusivamente en páginas públicas de Garciloga, con su fuente original.</p>
    </header>
    {companies.length>0&&<nav aria-label={t('nara.title')}><p>{t('nara.title')}:{' '}
      {companies.map((company,index)=><span key={company.id}>{index>0&&' · '}<Link translate="no" href={`/business/operations/${company.id}/knowledge#nara`}>{company.name}</Link></span>)}</p></nav>}
    <NaraKnowledgeChat authenticated/>
    <footer className={styles.footer}>
      <p>Este modo no utiliza ChatGPT, Claude ni modelos preentrenados. Busca coincidencias en contenido publicado y puede no comprender preguntas complejas. No consulta datos privados de tu organización.</p>
      <Link href="/help">Abrir Centro de ayuda</Link>
    </footer>
  </main></LocalizedServer>;
}
