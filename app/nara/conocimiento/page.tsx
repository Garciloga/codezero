import LocalizedServer from "../../components/localization/server";
import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
import {accountNavigation} from '../../../lib/organization-server';
import NaraKnowledgeChat from '../../components/nara-knowledge-chat';
import styles from './site-brain.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Nara · Conocimiento Garciloga',robots:{index:false,follow:false}};

export default async function GarcilogaKnowledgePage(){
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1')notFound();
  const account=await accountNavigation();
  if(!account)redirect('/login');
  return <LocalizedServer><main className={`wrap ${styles.page}`}>
    <header className={styles.hero}>
      <p className={styles.eyebrow}>GARCILOGA · NARA NATIVE</p>
      <h1>Conocimiento Garciloga</h1>
      <p>Respuestas basadas exclusivamente en páginas públicas de Garciloga, con su fuente original.</p>
    </header>
    <NaraKnowledgeChat authenticated/>
    <footer className={styles.footer}>
      <p>Este modo no utiliza ChatGPT, Claude ni modelos preentrenados. Busca coincidencias en contenido publicado y puede no comprender preguntas complejas. No consulta datos privados de tu organización.</p>
      <Link href="/help">Abrir Centro de ayuda</Link>
    </footer>
  </main></LocalizedServer>;
}
