'use client';
import LocalizedClient from "./localization/client";
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useRouter,useSearchParams} from 'next/navigation';
import {smartWelcomeCopy,smartWelcomeDecision,type WelcomeGoal,type WelcomeSignals,type WelcomeLocale} from '../../lib/smart-welcome';
import styles from './orbit-welcome-wizard.module.css';
import { Button, RadioGroup } from "../ui";

/** Consent-free guidance: 4 steps, device-only goal, no automatic notification or biometric opt-in. */
const GOALS=[
 {id:'role',label:'Desarrollarme en mi puesto actual'},
 {id:'career',label:'Prepararme para una nueva posición'},
 {id:'team',label:'Fortalecer el trabajo de mi equipo'},
] as const;
type Goal=WelcomeGoal;
type Saved={completed:boolean;goal:Goal|null};
export const WELCOME_CARD_HIDDEN_PREFIX='garciloga:welcome:card-hidden:v1:';
const STEPS=['Bienvenida','Tu objetivo','Primera ruta','Recordatorios y seguridad'] as const;
const labels={
 es:{tag:'TU GARCILOGA · PRIMEROS PASOS',skip:'Omitir por ahora',step:'Paso',of:'de',welcome:'Tu futuro profesional empieza aquí',welcomeDetail:'Una recomendación basada en tu aprendizaje real, sin estimar avances.',goal:'¿Qué deseas desarrollar?',choose:'Elige un objetivo personal',options:['Desarrollarme en mi puesto actual','Prepararme para una nueva posición','Fortalecer el trabajo de mi equipo'],privacy:'Tu preferencia se guarda únicamente en este dispositivo y no cambia permisos ni asignaciones.',next:'Tu siguiente paso',nextDetail:'Esta recomendación utiliza los datos disponibles de tu cuenta.',notifications:'Tus recordatorios y seguridad',notificationsDetail:'Administra tus avisos en Perfil. Las funciones biométricas y notificaciones de Android se activan solo con tu consentimiento, desde sus propios controles.',notificationsLink:'Preferencias de avisos',before:'Anterior',forward:'Continuar',done:'Terminar',edit:'Configurar mi experiencia',view:'Abrir mi siguiente paso',progress:'Tu camino, paso a paso'},
 en:{tag:'YOUR GARCILOGA · FIRST STEPS',skip:'Skip for now',step:'Step',of:'of',welcome:'Your professional future starts here',welcomeDetail:'A recommendation based on actual learning progress, without estimating results.',goal:'What would you like to develop?',choose:'Choose a personal goal',options:['Grow in my current role','Prepare for a new position','Support my team’s development'],privacy:'Your preference stays on this device and never changes permissions or assignments.',next:'Your next step',nextDetail:'This recommendation uses the information available in your account.',notifications:'Reminders and security',notificationsDetail:'Manage notifications in Profile. Android biometrics and alerts require your explicit consent in their own controls.',notificationsLink:'Notification preferences',before:'Back',forward:'Continue',done:'Finish',edit:'Customize my experience',view:'Open my next step',progress:'Your journey, step by step'},
 pt:{tag:'SEU GARCILOGA · PRIMEIROS PASSOS',skip:'Pular por enquanto',step:'Passo',of:'de',welcome:'Seu futuro profissional começa aqui',welcomeDetail:'Uma recomendação baseada no seu progresso real, sem estimativas.',goal:'O que você gostaria de desenvolver?',choose:'Escolha um objetivo pessoal',options:['Crescer no meu cargo atual','Preparar-me para outro cargo','Fortalecer minha equipe'],privacy:'Sua preferência fica somente neste dispositivo e não altera permissões nem atribuições.',next:'Seu próximo passo',nextDetail:'Esta recomendação usa os dados disponíveis da sua conta.',notifications:'Lembretes e segurança',notificationsDetail:'Gerencie notificações no Perfil. A biometria e os alertas do Android exigem seu consentimento nos controles específicos.',notificationsLink:'Preferências de avisos',before:'Anterior',forward:'Continuar',done:'Concluir',edit:'Personalizar minha experiência',view:'Abrir próximo passo',progress:'Sua jornada, passo a passo'},
 fr:{tag:'VOTRE GARCILOGA · PREMIERS PAS',skip:'Passer pour le moment',step:'Étape',of:'sur',welcome:'Votre avenir professionnel commence ici',welcomeDetail:'Une recommandation fondée sur votre progression réelle, sans estimation fictive.',goal:'Que souhaitez-vous développer ?',choose:'Choisissez un objectif personnel',options:['Évoluer dans mon poste actuel','Me préparer à un nouveau poste','Soutenir le développement de mon équipe'],privacy:'Votre choix reste sur cet appareil et ne modifie ni les autorisations ni les affectations.',next:'Votre prochaine étape',nextDetail:'Cette recommandation utilise les données disponibles dans votre compte.',notifications:'Rappels et sécurité',notificationsDetail:'Gérez les notifications dans votre profil. La biométrie et les alertes Android exigent votre consentement explicite via leurs propres contrôles.',notificationsLink:'Préférences de notification',before:'Précédent',forward:'Continuer',done:'Terminer',edit:'Personnaliser mon expérience',view:'Ouvrir ma prochaine étape',progress:'Votre parcours, étape par étape'}
} as const;

export default function OrbitWelcomeWizard({userId,signals,locale='es'}:{userId:string;signals:WelcomeSignals;locale?:WelcomeLocale}){
 const key='garciloga:welcome:v3:'+userId;
 const router=useRouter();
 const params=useSearchParams();
 const requested=params.get('guia')==='bienvenida';
 const modal=useRef<HTMLDialogElement>(null);
 const [ready,setReady]=useState(false);
 const [completed,setCompleted]=useState(false);
 // Card visibility is a separate, per-account UI preference: hiding never alters onboarding progress.
 const hiddenKey=WELCOME_CARD_HIDDEN_PREFIX+userId;
 const [cardHidden,setCardHidden]=useState(false);
 const [justHidden,setJustHidden]=useState(false);
 const [open,setOpen]=useState(false);
 const [step,setStep]=useState(0);
 const [goal,setGoal]=useState<Goal|null>(null);
 const t=labels[locale]??labels.es;
 useEffect(()=>{
  try{
   const value=JSON.parse(localStorage.getItem(key)??'null') as Saved|null;
   if(value&&GOALS.some(g=>g.id===value.goal))setGoal(value.goal);
   setCompleted(Boolean(value?.completed));
  }catch{/* Private mode: leave the optional goal unselected. */setCompleted(false);}
  try{setCardHidden(localStorage.getItem(hiddenKey)==='1');}catch{setCardHidden(false);}
  // The welcome guide no longer takes over the home screen on every visit.
  setOpen(requested);
  setReady(true);
 },[key,hiddenKey,requested]);
 useEffect(()=>{
  const dialog=modal.current;
  if(!open||!dialog)return;
  if(!dialog.open)dialog.showModal();
  return ()=>{if(dialog.open)dialog.close();};
 },[open,ready]);
 const clearGuideQuery=()=>{
  if(!requested)return;
  const next=new URLSearchParams(params.toString());
  next.delete('guia');
  router.replace('/inicio'+(next.size?'?'+next.toString():''),{scroll:false});
 };
 const dismiss=()=>{setOpen(false);clearGuideQuery();};
 const finish=()=>{
  try{localStorage.setItem(key,JSON.stringify({completed:true,goal} satisfies Saved));}catch{}
  setCompleted(true);
  setOpen(false);
  window.dispatchEvent(new Event('garciloga:welcome:updated'));
 };
 const complete=()=>{finish();clearGuideQuery();};
 const hideCard=()=>{
  try{localStorage.setItem(hiddenKey,'1');}catch{}
  setCardHidden(true);setJustHidden(true);
  window.dispatchEvent(new Event('garciloga:welcome:updated'));
 };
 const restoreCard=()=>{
  try{localStorage.removeItem(hiddenKey);}catch{}
  setCardHidden(false);setJustHidden(false);
  window.dispatchEvent(new Event('garciloga:welcome:updated'));
 };
 const recommendation=smartWelcomeDecision({...signals,goal:goal===null?null:goal});
 const suggestion=smartWelcomeCopy(locale,recommendation.reason);
 const choices=GOALS.filter(item=>item.id!=='team'||signals.canViewTeam);
 if(!ready)return null;
 const orientationLabels={
  es:{hide:'Ocultar guía',hidden:'Guía oculta. Puedes consultarla cuando quieras desde Ayuda o en «Tu orientación» de tu menú.',undo:'Deshacer',closeNotice:'Cerrar aviso',title:'Tus primeros pasos',subtitle:'Una guía personalizada para orientar tu progreso y acercarte a tus objetivos profesionales.',action:'Continuar mi avance',step:'Paso',of:'de'},
  en:{hide:'Hide guide',hidden:'Guide hidden. You can open it anytime from Help or “Your orientation” in your menu.',undo:'Undo',closeNotice:'Dismiss notice',title:'Your first steps',subtitle:'A personal guide to explore your progress and move toward your career goals.',action:'Continue my progress',step:'Step',of:'of'},
  pt:{hide:'Ocultar guia',hidden:'Guia oculto. Você pode consultá-lo quando quiser na Ajuda ou em «Sua orientação» no seu menu.',undo:'Desfazer',closeNotice:'Fechar aviso',title:'Seus primeiros passos',subtitle:'Um guia personalizado para acompanhar seu progresso e chegar aos seus objetivos profissionais.',action:'Continuar meu progresso',step:'Passo',of:'de'},
  fr:{hide:'Masquer le guide',hidden:'Guide masqué. Vous pouvez le consulter à tout moment depuis l’Aide ou « Votre orientation » dans votre menu.',undo:'Annuler',closeNotice:'Fermer l’avis',title:'Vos premiers pas',subtitle:'Un guide personnalisé pour suivre vos progrès et avancer vers vos objectifs professionnels.',action:'Poursuivre ma progression',step:'Étape',of:'sur'},
 } as const;
 const copy=orientationLabels[locale]??orientationLabels.es;
 return <LocalizedClient><>
  {justHidden&&<div className={styles.welcomeHiddenNotice} role="status" data-welcome-card="hidden-notice">
   <span>{copy.hidden}</span>
   <Button variant="secondary" onClick={restoreCard}>{copy.undo}</Button>
   <button type="button" className={styles.welcomeNoticeClose} aria-label={copy.closeNotice} onClick={()=>setJustHidden(false)}>×</button>
  </div>}
  {!completed&&!cardHidden&&<section className={styles.welcomeCard} aria-label={copy.title} data-welcome-card="pending">
   <div className={styles.welcomeHero}>
    <button type="button" className={styles.welcomeClose} onClick={hideCard} aria-label={copy.hide} title={copy.hide} data-welcome-card-hide>
     <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg>
    </button>
    <div className={styles.welcomeCopy}><h2>{copy.title}</h2><p>{copy.subtitle}</p></div>
    <svg className={styles.welcomeLandscape} viewBox="0 0 360 250" fill="none" aria-hidden="true" focusable="false">
      <path d="M0 208Q58 158 125 181Q172 95 243 119Q292 45 360 98V250H0Z" fill="#a3cfae"/>
      <path d="M0 237Q84 169 152 193Q230 145 274 176Q319 131 360 154V250H0Z" fill="#569c80"/>
      <path d="M35 252C94 229 111 228 158 221C207 214 186 189 164 182C144 176 145 162 196 155C261 146 281 134 259 119C241 104 265 94 299 82" stroke="#F8F5D7" strokeWidth="22" strokeLinecap="round"/>
      <path d="M299 84V26" stroke="#FAF8EA" strokeWidth="5" strokeLinecap="round"/>
      <path d="M301 27Q321 16 346 31L301 43Z" fill="#E8EAA0"/>
      <path d="M0 222Q20 197 45 215M340 207Q358 189 375 206" stroke="#D3EAD2" strokeWidth="13" strokeLinecap="round" opacity=".65"/>
    </svg>
   </div>
   <div className={styles.welcomeFoot}>
    <div className={styles.welcomeProgress} role="group" aria-label={copy.step+' '+(step+1)+' '+copy.of+' '+STEPS.length}>
     {STEPS.map((item,i)=><span key={item} className={i<=step?styles.welcomeProgressActive:''} />)}
    </div>
    <p className={styles.welcomeStep}>{copy.step} {step+1} {copy.of} {STEPS.length} · {t.progress}</p>
    <button className={styles.welcomeStart} type="button" onClick={()=>setOpen(true)}>{copy.action} <span aria-hidden="true">→</span></button>
   </div>
  </section>}
  {open&&createPortal(<dialog ref={modal} className={styles.dialog}
  aria-label={t.tag}
  onCancel={event=>{event.preventDefault();dismiss();}}
  onClick={event=>{if(event.target===event.currentTarget)dismiss();}}>
   <div className={styles.wizard}>
    <div className={styles.top}><span className={styles.eyebrow}>{t.tag}</span><button type="button" className={styles.skip} onClick={dismiss}>{t.skip}</button></div>
    <div className={styles.progress} role="group" aria-label={t.step+' '+(step+1)+' '+t.of+' '+STEPS.length}>
     {STEPS.map((label,i)=><span key={label} className={i<=step?styles.current:''} title={label}/>)}
    </div>
    <p className={styles.step}>{t.step} {step+1} {t.of} {STEPS.length} · {t.progress}</p>
    {step===0&&<><h2>{t.welcome}</h2><p>{t.welcomeDetail}</p><div className={styles.advice}><strong>{suggestion.title}</strong><span>{suggestion.detail}</span></div></>}
    {step===1&&<><h2>{t.goal}</h2><RadioGroup variant="cards" label={t.choose} name={'goal-'+userId} value={goal??undefined} onChange={id=>setGoal(id as typeof goal)} options={choices.map(item=>({ id: item.id, label: t.options[item.id==='role'?0:item.id==='career'?1:2] }))} /><small>{t.privacy}</small></>}
    {step===2&&<><h2>{t.next}</h2><p>{t.nextDetail}</p><div className={styles.advice}><strong>{suggestion.title}</strong><span>{suggestion.detail}</span></div><div className={styles.links}><Link prefetch={false} href={recommendation.href} onClick={()=>setOpen(false)}>{suggestion.action}</Link><Link prefetch={false} href="/weekly-cases" onClick={()=>setOpen(false)}>{locale==='es'?'Probar un reto':locale==='pt'?'Experimentar um desafio':locale==='fr'?'Essayer un défi':'Try a challenge'}</Link></div></>}
    {step===3&&<><h2>{t.notifications}</h2><p>{t.notificationsDetail}</p><div className={styles.links}><Link prefetch={false} href="/profile" onClick={()=>setOpen(false)}>{t.notificationsLink}</Link></div><small>{t.privacy}</small></>}
    <div className={styles.buttons}>
     {step>0&&<button type="button" className={styles.back} onClick={()=>setStep(s=>s-1)}>{t.before}</button>}
     <button type="button" className={styles.next} onClick={()=>step===STEPS.length-1?complete():setStep(s=>s+1)}>{step===STEPS.length-1?t.done:t.forward}</button>
    </div>
   </div>
 </dialog>,document.body)}
 </></LocalizedClient>;
}
