'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {usePathname,useRouter} from 'next/navigation';
import {useLanguage} from './localization/provider';
import LineIcon from './line-icon';
import {INTRO_GUIDE_IDS,guideIsFinished,finishGuide,reopenGuide} from '../../lib/intro-guides.mjs';
import styles from './intro-guides.module.css';

type Guide='recorrido'|'diagnostico';
type Status=Record<Guide,boolean>;
const COPY={
 es:{section:'Tu orientación inicial',recorrido:'Mi recorrido inicial',diagnostico:'Mi punto de partida',finishTour:'Ya terminé mi recorrido',finishBaseline:'Ya revisé mi punto de partida',done:'Completado. Ya no aparece entre tus accesos pendientes.',undo:'Volver a mostrar el acceso',note:'Solo se oculta el acceso rápido en este navegador. Tu progreso y tus evidencias no cambian.',lead:'Cuando termines de explorar, puedes retirar este acceso de tu inicio.',error:'No se pudo guardar este cambio en tu navegador. Revisa los permisos de almacenamiento e inténtalo otra vez.'},
 en:{section:'Getting started',recorrido:'My first steps',diagnostico:'My starting point',finishTour:'I finished my first steps',finishBaseline:'I reviewed my starting point',done:'Completed. This shortcut is no longer shown as pending.',undo:'Show shortcut again',note:'Only this shortcut is hidden in this browser. Your progress and evidence do not change.',lead:'When you finish exploring, you can remove this shortcut from Home.',error:'This browser could not save the change. Check storage permissions and try again.'},
 pt:{section:'Orientação inicial',recorrido:'Meu percurso inicial',diagnostico:'Meu ponto de partida',finishTour:'Concluí meu percurso',finishBaseline:'Revisei meu ponto de partida',done:'Concluído. O atalho não aparece mais entre os pendentes.',undo:'Mostrar atalho novamente',note:'Apenas o atalho é ocultado neste navegador. O progresso e as evidências permanecem.',lead:'Ao terminar de explorar, você pode retirar este atalho do início.',error:'Não foi possível salvar neste navegador. Verifique as permissões de armazenamento e tente novamente.'},
 fr:{section:'Premiers pas',recorrido:'Mon parcours initial',diagnostico:'Mon point de départ',finishTour:'J’ai terminé mon parcours',finishBaseline:'J’ai consulté mon point de départ',done:'Terminé. Ce raccourci n’apparaît plus parmi les éléments en attente.',undo:'Réafficher le raccourci',note:'Seul ce raccourci est masqué dans ce navigateur. Votre progression et vos preuves restent inchangées.',lead:'Après votre visite, vous pouvez retirer ce raccourci de l’accueil.',error:'Impossible d’enregistrer ce choix dans ce navigateur. Vérifiez les autorisations de stockage et réessayez.'}
} as const;
const ITEMS:Record<Guide,{href:string;icon:string}>={recorrido:{href:'/primeros-pasos',icon:'route'},diagnostico:{href:'/mi-diagnostico',icon:'map'}};
const CHANGE_EVENT='garciloga:intro-guides-changed';

function useGuideStatus(userId:string){
 const pathname=usePathname();
 const [status,setStatus]=useState<Status|null>(null);
 useEffect(()=>{
  const read=()=>{
   let storage:Storage|null=null;
   try{storage=window.localStorage;}catch{}
   setStatus({
    recorrido:guideIsFinished(storage,userId,'recorrido'),
    diagnostico:guideIsFinished(storage,userId,'diagnostico'),
   });
  };
  read();
  window.addEventListener('storage',read);
  window.addEventListener(CHANGE_EVENT,read);
  return ()=>{window.removeEventListener('storage',read);window.removeEventListener(CHANGE_EVENT,read);};
 },[userId,pathname]);
 return status;
}
function updateGuide(userId:string,guide:Guide,completed:boolean){
 let storage:Storage|null=null;
 try{storage=window.localStorage;}catch{}
 const ok=completed?finishGuide(storage,userId,guide):reopenGuide(storage,userId,guide);
 if(ok)window.dispatchEvent(new Event(CHANGE_EVENT));
 return ok;
}
function useWords(){
 const {locale}=useLanguage();
 return COPY[locale as keyof typeof COPY]??COPY.es;
}

/** Small aligned links on desktop; never two oversized full-width buttons. */
export function IntroDesktopLinks({userId}:{userId:string}){
 const status=useGuideStatus(userId),words=useWords();
 if(!status)return null;
 const pending=INTRO_GUIDE_IDS.filter(guide=>!status[guide as Guide]) as Guide[];
 if(!pending.length)return null;
 return <nav className={styles.desktopLinks} aria-label={words.section} data-intro-desktop="true">
   <span className={styles.desktopCaption}>{words.section}</span>
   {pending.map(guide=><Link prefetch={false} key={guide} href={ITEMS[guide].href} className={styles.desktopLink}>
     <LineIcon kind={ITEMS[guide].icon} size={16}/><span>{words[guide]}</span>
   </Link>)}
 </nav>;
}

/** The existing avatar menu owns the mobile entry: no extra top-bar button. */
export function IntroMobileMenu({userId}:{userId:string}){
 const status=useGuideStatus(userId),words=useWords();
 if(!status)return null;
 const pending=INTRO_GUIDE_IDS.filter(guide=>!status[guide as Guide]) as Guide[];
 if(!pending.length)return null;
 return <section className={styles.menuSection} data-intro-mobile="true" aria-label={words.section}>
    <h2 className={styles.menuTitle}>{words.section}</h2>
    {pending.map(guide=><Link prefetch={false} key={guide} className={styles.menuLink} href={ITEMS[guide].href}>
      <LineIcon kind={ITEMS[guide].icon} size={20}/><span>{words[guide]}</span>
      <LineIcon kind="navigate" size={16}/>
    </Link>)}
 </section>;
}

/** Explicit confirmation: neither page currently tracks all steps as a completion event. */
export function IntroGuideFinish({userId,guide}:{userId:string;guide:Guide}){
 const status=useGuideStatus(userId),words=useWords();
 const router=useRouter();
 const [error,setError]=useState(false);
 if(!status)return null;
 const completed=status[guide];
 const mark=()=>{
   if(updateGuide(userId,guide,true)){setError(false);router.push('/inicio');}
   else setError(true);
 };
 return <section className={styles.finish} data-intro-finish={guide} aria-label={words[guide]}>
  <div className={styles.finishCopy}>
   <strong>{completed?words.done:words[guide]}</strong>
   <p>{completed?words.note:words.lead}</p>
  </div>
  {completed
   ? <button className={styles.undo} type="button" onClick={()=>{if(updateGuide(userId,guide,false))setError(false);else setError(true);}}>{words.undo}</button>
   : <button type="button" className={styles.finishButton} onClick={mark}>{guide==='recorrido'?words.finishTour:words.finishBaseline}</button>}
  {error&&<p role="alert" className={styles.error}>{words.error}</p>}
 </section>;
}
