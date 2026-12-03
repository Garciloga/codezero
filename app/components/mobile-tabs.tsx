"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useLanguage} from "./localization/provider";
import LineIcon from "./line-icon";
import type {WorkspaceId} from "../../lib/navigation-workspaces";
import {mobileNavigationLabels} from "../../lib/localization/mobile-experience";

// Progressive tactile feedback: never blocks navigation or requests native permissions.
function softTap(){
  if(!matchMedia("(pointer: coarse)").matches||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  try{if(typeof navigator.vibrate==="function")navigator.vibrate(8);}catch{}
}

// "Más" opens the existing shell menu (all modules, profile, settings) instead of duplicating it.
function openShellMenu(){
  const menu=document.querySelector<HTMLDetailsElement>(".vivo-mobile-navigation");
  if(!menu)return;
  menu.open=true;
  menu.scrollIntoView({block:"start"});
  menu.querySelector<HTMLElement>("summary")?.focus();
}

const LABELS={
  es:["Inicio","Cursos","Mi ruta","Comunidad"],
  en:["Home","Courses","My path","Community"],
  pt:["Início","Cursos","Minha rota","Comunidade"],
  fr:["Accueil","Cours","Mon parcours","Communauté"],
} as const;

export default function MobileTabs({orgId,roleTrainingActive,coursesEnabled=false,prismaActive=false,teamTabAllowed=false,companyTabAllowed=false,platformTabAllowed=false,mobileCenterEnabled=false,workspace='personal',adaptTabs}:{orgId:string|null;roleTrainingActive:boolean;coursesEnabled?:boolean;prismaActive?:boolean;teamTabAllowed?:boolean;companyTabAllowed?:boolean;platformTabAllowed?:boolean;mobileCenterEnabled?:boolean;workspace?:WorkspaceId;
  /** GARCILOGA_ADAPTIVE_NAV only: drops tabs outside the verified plan/role; never adds or reorders. */
  adaptTabs?:<T extends {href:string;label:string}>(tabs:T[])=>T[]}) {
  const pathname=usePathname();
  const {locale}=useLanguage();
  const labels=LABELS[locale as keyof typeof LABELS]??LABELS.es;
  // Courses may be disabled on an account; never send the tab to an unavailable module.
  const courseHref=coursesEnabled?"/courses":"/practicar";
  const routeHref=roleTrainingActive?"/positions"+(orgId?"?organization_id="+encodeURIComponent(orgId):""):"/pasaporte";
  // Fail closed when reused outside the shell: organization membership alone never grants team navigation.
  // The shell must explicitly supply the server-filtered role gate.
  const showTeams=Boolean(orgId&&teamTabAllowed);
  const base=orgId?'/teams/'+encodeURIComponent(orgId):'';
  const names={
    es:{day:'Mi día',home:'Inicio',people:'Personas',training:'Formación',progress:'Avance',company:'Empresa',team:'Equipo',analysis:'Análisis',academy:'Academia',customers:'Clientes',support:'Soporte',personal:'Mi área'},
    en:{day:'My day',home:'Home',people:'People',training:'Training',progress:'Progress',company:'Company',team:'Team',analysis:'Insights',academy:'Academy',customers:'Clients',support:'Support',personal:'My space'},
    pt:{day:'Meu dia',home:'Início',people:'Pessoas',training:'Formação',progress:'Progresso',company:'Empresa',team:'Equipe',analysis:'Análise',academy:'Academia',customers:'Clientes',support:'Suporte',personal:'Meu espaço'},
    fr:{day:'Ma journée',home:'Accueil',people:'Personnes',training:'Formation',progress:'Progrès',company:'Entreprise',team:'Équipe',analysis:'Analyses',academy:'Académie',customers:'Clients',support:'Support',personal:'Mon espace'}
  };
  const t=names[locale as keyof typeof names]??names.es;
  const is=(href:string)=>pathname===href.split('?')[0]||pathname.startsWith(href.split('?')[0]+'/');
  // Pocket has four primary destinations plus the existing support dock.
  // In Classic mode, preserve the original learning navigation unchanged.
  // Nara remains behind its existing release flag, never a fake active tab.
  const personal=mobileCenterEnabled?[
    {href:"/mobile",label:t.home,icon:"home",selected:pathname==="/mobile"},
    {href:"/mobile/jornada",label:t.day,icon:"clock",selected:is("/mobile/jornada")},
    {href:"/mobile/modulos",label:({es:"Módulos",en:"Modules",pt:"Módulos",fr:"Modules"}[locale]??"Módulos"),icon:"modules",selected:is("/mobile/modulos")},
    {href:"/profile",label:({es:"Perfil",en:"Profile",pt:"Perfil",fr:"Profil"}[locale]??"Perfil"),icon:"person",selected:is("/profile")},
  ]:[
    // Mobile structure (proposal A, nov 2026): Inicio · Aprender · Mi trabajo · Más.
    // Every destination removed from the bar stays reachable from "Más" (the shell menu).
    {href:"/inicio?vista=alumno",label:labels[0],icon:"home",selected:pathname==="/inicio"||pathname==="/dashboard"},
    {href:courseHref,label:({es:"Aprender",en:"Learn",pt:"Aprender",fr:"Apprendre"}[locale]??"Aprender"),icon:"course",selected:is(courseHref)||["/weekly-cases","/decisions","/tool-labs","/simulator","/detroid"].some(is)},
    orgId?{href:"/mi-trabajo",label:({es:"Mi trabajo",en:"My work",pt:"Meu trabalho",fr:"Mon travail"}[locale]??"Mi trabajo"),icon:"task",selected:["/mi-trabajo","/documentos","/asistencia","/time-off"].some(is)}
      :{href:routeHref,label:labels[2],icon:"route",selected:is(routeHref)||["/competencies","/pasaporte","/growth","/role-training"].some(is)},
  ];
  const links=[...(workspace==='platform'&&platformTabAllowed?[
    {href:'/inicio?vista=admin',label:t.home,icon:'dashboard',selected:pathname==='/inicio'},
    {href:'/admin/clients',label:t.customers,icon:'company',selected:is('/admin/clients')},
    {href:'/admin/metrics',label:t.analysis,icon:'analytics',selected:is('/admin/metrics')},
    {href:'/inicio?vista=alumno',label:t.personal,icon:'home',selected:false}
  ]:workspace==='company'&&companyTabAllowed&&orgId?[
    {href:'/inicio?vista=empresa',label:t.company,icon:'company',selected:pathname==='/inicio'},
    {href:base+'/academy',label:t.academy,icon:'academy',selected:is(base+'/academy')},
    {href:base+'/impact',label:t.analysis,icon:'analytics',selected:is(base+'/impact')},
    {href:'/inicio?vista=alumno',label:t.personal,icon:'home',selected:false}
  ]:workspace==='team'&&showTeams&&orgId?[
    {href:base,label:t.team,icon:'team',selected:pathname===base},
    {href:base+'/people',label:t.people,icon:'person',selected:is(base+'/people')},
    {href:base+'/progress',label:t.progress,icon:'progress',selected:is(base+'/progress')},
    {href:'/inicio?vista=alumno',label:t.personal,icon:'home',selected:false}
  ]:personal)];
  const modulesLabel=({es:"Módulos",en:"Modules",pt:"Módulos",fr:"Modules"}[locale]??"Módulos");
  return <nav className={"garciloga-mobile-tabs"+(mobileCenterEnabled?"":" gx-hr-classic-tabs")} aria-label={mobileNavigationLabels[locale]}>
    {(adaptTabs?adaptTabs(links):links).map(item=><Link prefetch={false} key={item.href} href={item.href} onClick={event=>{if(event.detail>0)softTap();}}
      aria-label={item.label} title={item.label} aria-current={item.selected?"page":undefined}>
      <LineIcon kind={item.icon}/><span>{item.label}</span>
    </Link>)}
    <button type="button" className="gx-mobile-more" onClick={()=>{softTap();openShellMenu();}}
      aria-label={mobileCenterEnabled?({es:"Más: todos los módulos",en:"More: all modules",pt:"Mais: todos os módulos",fr:"Plus : tous les modules"}[locale]??"Más"):({es:"Módulos: abrir todos los accesos",en:"Modules: open all shortcuts",pt:"Módulos: abrir todos os acessos",fr:"Modules : ouvrir tous les accès"}[locale]??modulesLabel)}>
      <LineIcon kind="modules"/><span>{mobileCenterEnabled?({es:"Más",en:"More",pt:"Mais",fr:"Plus"}[locale]??"Más"):modulesLabel}</span>
    </button>
    {/* The SupportLauncher owns this dedicated slot. No floating overlay on mobile. */}
    <div className="gx-support-dock-slot" aria-hidden={false}/>
  </nav>;
}

