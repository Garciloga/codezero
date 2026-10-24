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

type Audience="learner"|"manager"|"company";
type Step={heading:string;body:string};
/** Manager and company steps describe panels that already exist; no new data is read. */
const ROLE_STEPS:Record<Exclude<Audience,"learner">,Record<keyof typeof CONTENT,readonly Step[]>>={
  manager:{
    es:[
      {heading:"Mira a tu equipo de un vistazo",body:"El mapa de habilidades muestra el avance de las personas que te reportan, según los permisos de tu organización."},
      {heading:"Prepara tus reuniones 1:1",body:"La guía de conversación sugiere temas a partir de actividades reales. No evalúa desempeño ni decide ascensos."},
      {heading:"Ajusta tu panel",body:"En Personalizar puedes ocultar o mostrar secciones. El cambio se guarda en este navegador para esta organización."}
    ],
    en:[
      {heading:"See your team at a glance",body:"The skills map shows progress for people who report to you, within your organization’s permissions."},
      {heading:"Prepare your 1:1 meetings",body:"The conversation guide suggests topics from real activity. It does not rate performance or decide promotions."},
      {heading:"Adjust your dashboard",body:"Use Customize to show or hide sections. The change is saved in this browser for this organization."}
    ],
    pt:[
      {heading:"Veja sua equipe de relance",body:"O mapa de habilidades mostra o progresso de quem se reporta a você, conforme as permissões da organização."},
      {heading:"Prepare suas reuniões 1:1",body:"O guia de conversa sugere temas a partir de atividades reais. Não avalia desempenho nem decide promoções."},
      {heading:"Ajuste seu painel",body:"Em Personalizar você pode mostrar ou ocultar seções. A mudança fica salva neste navegador para esta organização."}
    ],
    fr:[
      {heading:"Voyez votre équipe d’un coup d’œil",body:"La carte des compétences montre la progression de vos collaborateurs, selon les droits de votre organisation."},
      {heading:"Préparez vos entretiens 1:1",body:"Le guide de conversation propose des sujets issus d’activités réelles. Il n’évalue pas la performance et ne décide pas des promotions."},
      {heading:"Ajustez votre tableau de bord",body:"Avec Personnaliser, affichez ou masquez des sections. Le choix est conservé dans ce navigateur pour cette organisation."}
    ]
  },
  company:{
    es:[
      {heading:"Avance por puesto",body:"Consulta qué tanto cubre cada puesto las prácticas prioritarias. Es una referencia formativa y requiere revisión humana."},
      {heading:"Licencias y alertas siempre visibles",body:"La misión, los indicadores críticos, las licencias y las alertas no se pueden ocultar para que nada importante pase desapercibido."},
      {heading:"Reporte de impacto y accesos",body:"Abre el reporte de impacto y los accesos rápidos, o escóndelos desde Personalizar. La preferencia se guarda por organización."}
    ],
    en:[
      {heading:"Progress by role",body:"See how much each role covers its priority practices. It is a learning reference and needs human review."},
      {heading:"Licenses and alerts always visible",body:"Mission, critical indicators, licenses and alerts cannot be hidden, so nothing important goes unnoticed."},
      {heading:"Impact report and shortcuts",body:"Open the impact report and quick links, or hide them from Customize. The preference is saved per organization."}
    ],
    pt:[
      {heading:"Progresso por cargo",body:"Veja quanto cada cargo cobre das práticas prioritárias. É uma referência formativa e exige revisão humana."},
      {heading:"Licenças e alertas sempre visíveis",body:"Missão, indicadores críticos, licenças e alertas não podem ser ocultados, para que nada importante passe despercebido."},
      {heading:"Relatório de impacto e atalhos",body:"Abra o relatório de impacto e os atalhos, ou oculte-os em Personalizar. A preferência fica salva por organização."}
    ],
    fr:[
      {heading:"Progression par poste",body:"Voyez dans quelle mesure chaque poste couvre ses pratiques prioritaires. C’est un repère de formation qui exige une revue humaine."},
      {heading:"Licences et alertes toujours visibles",body:"Mission, indicateurs critiques, licences et alertes ne peuvent pas être masqués, pour ne rien laisser passer."},
      {heading:"Rapport d’impact et raccourcis",body:"Ouvrez le rapport d’impact et les raccourcis, ou masquez-les via Personnaliser. Le choix est conservé par organisation."}
    ]
  }
};

function storageKey(audience:Audience="learner",organizationId=""){
  // Same authenticated-account identity already used by appearance and home layouts.
  const account=document.documentElement.dataset.appearanceKey;
  if(!account||!account.startsWith('codezero.appearance.v1:account:'))return null;
  // The learner key is unchanged so people who already finished the guide do not see it again.
  return audience==="learner" ? "garciloga.first-visit.v1:"+account : "garciloga.first-visit.v1:"+account+":"+encodeURIComponent(organizationId)+":"+audience;
}

export default function FirstVisitGuide({audience="learner",organizationId=""}:{audience?:Audience;organizationId?:string}){
  const {locale}=useLanguage();
  const lang=(locale in CONTENT?locale:"es") as keyof typeof CONTENT;
  const words={...CONTENT[lang],steps:audience==="learner"?CONTENT[lang].steps:ROLE_STEPS[audience][lang]};
  const [open,setOpen]=useState(false);
  const [step,setStep]=useState(0);
  const [ready,setReady]=useState(false);
  const [manual,setManual]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const launch=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    // First access is inline and never steals focus. A dismissal/completion is
    // remembered only for the authenticated account, audience and organization.
    setStep(0);
    setManual(false);
    try{
      const key=storageKey(audience,organizationId);
      const seen=key?localStorage.getItem(key)==='done':true;
      setOpen(!seen);
    }catch{setOpen(true);}
    setReady(true);
  },[audience,organizationId]);
  useEffect(()=>{
    // Avoid stealing focus at page load; restore it only during an explicit tour.
    if(open&&manual)heading.current?.focus();
  },[open,manual,step]);
  function close(){
    setOpen(false);
    setManual(false);
    try{const key=storageKey(audience,organizationId);if(key)localStorage.setItem(key,"done");}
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
