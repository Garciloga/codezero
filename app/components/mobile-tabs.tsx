"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useLanguage} from "./localization/provider";
import LineIcon from "./line-icon";
import {mobileNavigationLabels} from "../../lib/localization/mobile-experience";

// Progressive tactile feedback: never blocks navigation or requests native permissions.
function softTap(){
  if(!matchMedia("(pointer: coarse)").matches||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  try{if(typeof navigator.vibrate==="function")navigator.vibrate(8);}catch{}
}

const LABELS={
  es:["Inicio","Cursos","Mi ruta","Comunidad","Ajustes"],
  en:["Home","Courses","My path","Community","Settings"],
  pt:["Início","Cursos","Minha rota","Comunidade","Ajustes"],
  fr:["Accueil","Cours","Mon parcours","Communauté","Réglages"],
} as const;

export default function MobileTabs({orgId,roleTrainingActive,coursesEnabled=false,prismaActive=false,teamTabAllowed=false}:{orgId:string|null;roleTrainingActive:boolean;coursesEnabled?:boolean;prismaActive?:boolean;teamTabAllowed?:boolean}) {
  const pathname=usePathname();
  const {locale}=useLanguage();
  const labels=LABELS[locale as keyof typeof LABELS]??LABELS.es;
  // Courses may be disabled on an account; never send the tab to an unavailable module.
  const courseHref=coursesEnabled?"/courses":"/practicar";
  const routeHref=roleTrainingActive?"/positions"+(orgId?"?organization_id="+encodeURIComponent(orgId):""):"/pasaporte";
  // Fail closed when reused outside the shell: organization membership alone never grants team navigation.
  // The shell must explicitly supply the server-filtered role gate.
  const showTeams=Boolean(orgId&&teamTabAllowed);
  const links=[
    {href:"/inicio?vista=alumno",label:labels[0],icon:"home",selected:pathname==="/inicio"||pathname==="/dashboard"},
    {href:courseHref,label:coursesEnabled?labels[1]:({es:"Practicar",en:"Practice",pt:"Praticar",fr:"Pratiquer"}[locale]??"Practicar"),icon:"learning",selected:coursesEnabled?pathname==="/courses"||pathname.startsWith("/courses/"):["/practicar","/simulator","/weekly-cases","/decisions","/tool-labs"].some(p=>pathname===p||pathname.startsWith(p+"/"))},
    {href:showTeams?"/teams/"+encodeURIComponent(orgId!):routeHref,label:showTeams?({es:"Equipos",en:"Teams",pt:"Equipes",fr:"Équipes"}[locale]??"Equipos"):labels[2],icon:showTeams?"people":"learning",selected:showTeams?(pathname==="/teams/"+orgId||pathname.startsWith("/teams/"+orgId+"/")):["/positions","/pasaporte","/learn","/role-training","/competencies","/certificates","/growth","/diplomas","/role-skills"].some(p=>pathname===p||pathname.startsWith(p+"/"))},
    prismaActive?{href:"/detroid",label:"Prisma",icon:"learning",selected:pathname==="/detroid"||pathname.startsWith("/detroid/")}:{href:"/community",label:labels[3],icon:"people",selected:pathname==="/community"||pathname.startsWith("/community/")},
    {href:"/profile",label:labels[4],icon:"settings",selected:pathname==="/profile"||pathname.startsWith("/profile/")},
  ];
  return <nav className="garciloga-mobile-tabs" aria-label={mobileNavigationLabels[locale]}>
    {links.map(item=><Link prefetch={false} key={item.href} href={item.href} onClick={event=>{if(event.detail>0)softTap();}}
      aria-label={item.label} title={item.label} aria-current={item.selected?"page":undefined}>
      <LineIcon kind={item.icon}/><span>{item.label}</span>
    </Link>)}
  </nav>;
}

