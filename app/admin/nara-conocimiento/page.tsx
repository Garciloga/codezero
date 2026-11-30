import {notFound,redirect} from 'next/navigation';
import {createServerSupabase} from '../../../lib/supabase-server';
import {requireOwner} from '../../../lib/admin';
import NativeSiteKnowledgeAdmin from './client';
import ExperimentalLab from './experimental-lab';
import V100Lab from './v100-lab';
import V100Conversation from './v100-conversation';
import styles from './site-brain-admin.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Nara · Aprendizaje Garciloga',robots:{index:false,follow:false}};

export default async function NativeSiteKnowledgeAdminPage(){
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1')notFound();
  const supabase=await createServerSupabase();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)redirect('/login');
  try{await requireOwner(user.id);}catch{notFound();}
  return <main className={`wrap admin-workspace ${styles.page}`}>
    <div className={styles.header}>
      <div><p className={styles.eyebrow}>GARCILOGA · NARA NATIVE · SOLO PROPIETARIO</p>
        <h1>Aprendizaje de Garciloga</h1>
        <p>Controla qué páginas públicas se han leído, cuándo se actualizaron y qué falta verificar.</p>
      </div>
      <a className="btn secondary" href="/admin">Administración</a>
    </div>
    {process.env.GARCILOGA_NARA_V100_LAB_ENABLED==='1'&&<V100Lab/>}
    {process.env.GARCILOGA_NARA_V100_CONVERSATION_ENABLED==='1'&&<V100Conversation/>}
    <ExperimentalLab/>
    <NativeSiteKnowledgeAdmin/>
  </main>;
}
