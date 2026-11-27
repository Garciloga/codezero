'use client';
import {useState} from 'react';
import type {SuiteLocale} from '../../lib/growth-suite/catalog';
import styles from '../suite-desarrollo/suite.module.css';
import {Button,TextArea} from '../ui';
import design from './one-on-one.module.css';
const words={
 es:{goal:'Objetivo para conversar',learned:'Qué observé y qué evidencia tengo',support:'Qué apoyo necesito',agreement:'Próximo acuerdo propuesto',copy:'Copiar agenda a mi dispositivo',copied:'Agenda copiada',failed:'No se pudo copiar. Selecciona el texto manualmente.',privacy:'Borrador local: no se guarda ni envía a tu líder. Compártelo solo cuando tú lo decidas.',prompt:'Escribe para preparar la conversación (sin datos confidenciales)',script:['Objetivo','Evidencia disponible','Apoyo solicitado','Acuerdo propuesto']},
 en:{goal:'Discussion goal',learned:'What I observed and which evidence supports it',support:'Support I need',agreement:'Proposed next agreement',copy:'Copy agenda',copied:'Agenda copied',failed:'Unable to copy. Select the text manually.',privacy:'Local draft: not saved or sent to your manager. Share only when you choose.',prompt:'Prepare the discussion (no confidential information)',script:['Goal','Available evidence','Support requested','Proposed agreement']},
 pt:{goal:'Objetivo da conversa',learned:'O que observei e qual evidência tenho',support:'Qual apoio preciso',agreement:'Próximo acordo proposto',copy:'Copiar agenda',copied:'Agenda copiada',failed:'Não foi possível copiar. Selecione o texto manualmente.',privacy:'Rascunho local: não é salvo nem enviado ao líder.',prompt:'Prepare a conversa (sem dados confidenciais)',script:['Objetivo','Evidência disponível','Apoio solicitado','Acordo proposto']},
 fr:{goal:'Objectif de l’entretien',learned:'Mes observations et les preuves disponibles',support:'Aide nécessaire',agreement:'Prochain accord proposé',copy:'Copier la trame',copied:'Trame copiée',failed:'Impossible de copier. Sélectionnez le texte manuellement.',privacy:'Brouillon local : ni enregistré ni envoyé au responsable.',prompt:'Préparer l’entretien (sans informations confidentielles)',script:['Objectif','Preuves disponibles','Aide demandée','Accord proposé']}
} as const;
export default function OneOnOneDraft({locale}:{locale:SuiteLocale}){
 const t=words[locale]??words.es;const [fields,setFields]=useState(['','','','']);const [feedback,setFeedback]=useState<'copied'|'failed'|null>(null);
 const compiled=fields.map((v,i)=>t.script[i]+': '+(v.trim()||'—')).join('\n\n');
 return <section className={styles.panel+' '+design.panel} aria-label={t.prompt}><p className={styles.muted}>{t.privacy}</p><form onSubmit={e=>e.preventDefault()} className={styles.form+' '+design.form}>
  {[t.goal,t.learned,t.support,t.agreement].map((label,i)=><TextArea key={i} label={label} value={fields[i]} onChange={value=>{const next=[...fields];next[i]=value.slice(0,700);setFields(next);setFeedback(null);}} rows={3} maxLength={700} placeholder={t.prompt}/>)}
  <Button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(compiled);setFeedback('copied');}catch{setFeedback('failed');}}}>{t.copy}</Button>
  {feedback&&<p role="status">{feedback==='copied'?t.copied:t.failed}</p>}
 </form></section>;
}
