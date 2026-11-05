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

const LABELS={
  es:["Inicio","Cursos","Mi ruta","Comunidad"],
  en:["Home","Courses","My path","Community"],
  pt:["Início","Cursos","Minha rota","Comunidade"],
  fr:["Accueil","Cours","Mon parcours","Communauté"],
} as const;

export default function MobileTabs({orgId,roleTrainingActive,coursesEnabled=false,prismaActive=false,teamTabAllowed=false,companyTabAllowed=false,platformTabAllowed=false,mobileCenterEnabled=false,workspace='personal'}:{orgId:string|null;roleTrainingActive:boolean;coursesEnabled?:boolean;prismaActive?:boolean;teamTabAllowed?:boolean;companyTabAllowed?:boolean;platformTabAllowed?:boolean;mobileCenterEnabled?:boolean;workspace?:WorkspaceId}) {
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
  // Four primary personal tabs (plus the existing Nara/support slot).
  // Desktop/team/company/platform navigation remains unchanged.
  const personal=mobileCenterEnabled?[
    {href:"/inicio?vista=alumno",label:labels[0],icon:"home",selected:pathname==="/inicio"||pathname==="/dashboard"},
    {href:"/mobile",label:t.day,icon:"clock",selected:pathname==="/mobile"},
    prismaActive
      ? {href:"/mobile/decisiones",label:({es:"Decisiones",en:"Decisions",pt:"Decisões",fr:"Décisions"}[locale]??"Decisiones"),icon:"decision",selected:is("/mobile/decisiones")}
      : {href:courseHref,label:coursesEnabled?labels[1]:({es:"Practicar",en:"Practice",pt:"Praticar",fr:"Pratiquer"}[locale]??"Practicar"),icon:"course",selected:is(courseHref)},
    {href:"/mobile/progreso",label:t.progress,icon:"analytics",selected:is("/mobile/progreso")},
  ]:[
    {href:"/inicio?vista=alumno",label:labels[0],icon:"home",selected:pathname==="/inicio"||pathname==="/dashboard"},
    {href:courseHref,label:coursesEnabled?labels[1]:({es:"Practicar",en:"Practice",pt:"Praticar",fr:"Pratiquer"}[locale]??"Practicar"),icon:"course",selected:is(courseHref)||["/weekly-cases","/decisions","/tool-labs","/simulator"].some(is)},
    {href:routeHref,label:labels[2],icon:"route",selected:is(routeHref)||["/competencies","/pasaporte","/growth","/role-training"].some(is)},
    prismaActive?{href:"/detroid",label:"Prisma",icon:"prisma",selected:is("/detroid")}:{href:"/community",label:labels[3],icon:"people",selected:is("/community")},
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
  return <nav className="garciloga-mobile-tabs" aria-label={mobileNavigationLabels[locale]}>
    {links.map(item=><Link prefetch={false} key={item.href} href={item.href} onClick={event=>{if(event.detail>0)softTap();}}
      aria-label={item.label} title={item.label} aria-current={item.selected?"page":undefined}>
      <LineIcon kind={item.icon}/><span>{item.label}</span>
    </Link>)}
    {/* The SupportLauncher owns this dedicated slot. No floating overlay on mobile. */}
    <div className="gx-support-dock-slot" aria-hidden={false}/>
  </nav>;
}

