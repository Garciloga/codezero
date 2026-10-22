"use client";
import {useEffect,useRef,useState} from "react";
import {useLanguage} from "./localization/provider";

/** UX-10: first-visit guidance only; never edits academic progress or permissions. */
const CONTENT={
  es:{
    launch:"Ver guía de inicio",title:"Conoce tu espacio",progress:"Paso",of:"de",
    previous:"Anterior",next:"Siguiente",finish:"Terminar",skip:"Omitir guía",
    storage:"La decisión se recuerda en este navegador para tu cuenta.",
    steps:[
      {heading:"Empieza por tu siguiente paso",body:"La tarjeta principal muestra tu próxima lección o dónde elegir una ruta. Tu misión siempre está disponible."},
      {heading:"Aprende a tu ritmo",body:"Elige 5, 10 o 20 minutos y abre una práctica sugerida. Elegir el tiempo no modifica tu avance."},
      {heading:"Conserva tus evidencias",body:"En Mi desarrollo puedes consultar competencias, proyectos y certificados. Tu progreso se calcula con actividades reales."}
    ]
  },
  en:{
    launch:"View welcome guide",title:"Get to know your space",progress:"Step",of:"of",
    previous:"Back",next:"Next",finish:"Finish",skip:"Skip guide",
    storage:"Your choice is saved in this browser for your account.",
    steps:[
      {heading:"Start with your next step",body:"The main card shows your next lesson or where to choose a path. Your mission stays available."},
      {heading:"Learn at your pace",body:"Choose 5, 10 or 20 minutes and open a suggested exercise. Choosing a time does not change progress."},
      {heading:"Keep your evidence",body:"My development contains competencies, projects and certificates. Progress comes from real activities."}
    ]
  },
  pt:{
    launch:"Ver guia inicial",title:"Conheça seu espaço",progress:"Passo",of:"de",
    previous:"Voltar",next:"Próximo",finish:"Concluir",skip:"Pular guia",
    storage:"Sua escolha fica salva neste navegador para sua conta.",
    steps:[
      {heading:"Comece pelo próximo passo",body:"O cartão principal mostra sua próxima aula ou onde escolher uma trilha. Sua missão permanece visível."},
      {heading:"Aprenda no seu ritmo",body:"Escolha 5, 10 ou 20 minutos e abra uma prática sugerida. A escolha não altera seu progresso."},
      {heading:"Guarde suas evidências",body:"Em Meu desenvolvimento você encontra competências, projetos e certificados. O progresso usa atividades reais."}
    ]
  },
  fr:{
    launch:"Voir le guide d’accueil",title:"Découvrez votre espace",progress:"Étape",of:"sur",
    previous:"Retour",next:"Suivant",finish:"Terminer",skip:"Ignorer le guide",
    storage:"Votre choix est conservé dans ce navigateur pour votre compte.",
    steps:[
      {heading:"Commencez par votre prochaine étape",body:"La carte principale montre votre prochaine leçon ou le choix d’un parcours. Votre mission reste visible."},
      {heading:"Apprenez à votre rythme",body:"Choisissez 5, 10 ou 20 minutes et lancez un exercice. Ce choix ne modifie pas votre progression."},
      {heading:"Conservez vos preuves",body:"Dans Mon développement, retrouvez compétences, projets et certificats. Le progrès repose sur des activités réelles."}
    ]
  }
} as const;

function storageKey(){
  // Same authenticated-account identity already used by appearance and home layouts.
  const account=document.documentElement.dataset.appearanceKey;
  return account ? "garciloga.first-visit.v1:"+account : null;
}

export default function FirstVisitGuide(){
  const {locale}=useLanguage();
  const words=CONTENT[locale as keyof typeof CONTENT]??CONTENT.es;
  const [open,setOpen]=useState(false);
  const [step,setStep]=useState(0);
  const [ready,setReady]=useState(false);
  const [manual,setManual]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const launch=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    try{
      const key=storageKey();
      setOpen(key ? localStorage.getItem(key)!=="done" : true);
    }catch{setOpen(true);}
    setReady(true);
  },[]);
  useEffect(()=>{
    // Avoid stealing focus at page load; restore it only during an explicit tour.
    if(open&&manual)heading.current?.focus();
  },[open,manual,step]);
  function close(){
    setOpen(false);
    setManual(false);
    try{const key=storageKey();if(key)localStorage.setItem(key,"done");}
    catch{/* Storage blocked: dismissal still works during this visit. */}
    launch.current?.focus();
  }
  function restart(){setStep(0);setManual(true);setOpen(true);}
  const current=words.steps[step];
  return <>
    <button ref={launch} type="button" className="gx-tour-launch" onClick={open?close:restart}
      aria-controls="gx-first-visit-panel" aria-expanded={open} disabled={!ready}>
      {words.launch}
    </button>
    {ready&&open&&<section id="gx-first-visit-panel" className="gx-tour-panel"
      aria-labelledby="gx-tour-title" aria-describedby="gx-tour-explanation">
      <div className="gx-tour-heading">
        <div><p className="gx-tour-eyebrow">{words.progress} {step+1} {words.of} {words.steps.length}</p>
          <h2 id="gx-tour-title">{words.title}</h2></div>
        <button type="button" onClick={close} className="gx-tour-skip">{words.skip}</button>
      </div>
      <div className="gx-tour-body" aria-live="polite" aria-atomic="true">
        <h3 tabIndex={-1} ref={heading}>{current.heading}</h3>
        <p>{current.body}</p>
      </div>
      <div className="gx-tour-footer">
        <p id="gx-tour-explanation">{words.storage}</p>
        <div className="gx-tour-controls">
          {step>0&&<button type="button" className="gx-tour-previous" onClick={()=>setStep(s=>s-1)}>{words.previous}</button>}
          <button type="button" className="gx-tour-next" onClick={step===words.steps.length-1?close:()=>setStep(s=>s+1)}>
            {step===words.steps.length-1?words.finish:words.next}
          </button>
        </div>
      </div>
    </section>}
  </>;
}
