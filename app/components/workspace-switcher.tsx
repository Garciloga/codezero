"use client";
import Link from 'next/link';
import {useEffect,useId,useRef,useState} from 'react';
import {usePathname} from 'next/navigation';
import LineIcon from './line-icon';
import {useLanguage} from './localization/provider';
import type {WorkspaceId,WorkspaceOption} from '../../lib/navigation-workspaces';
import styles from './workspace-switcher.module.css';

const COPY={
 es:{heading:'Espacios de trabajo',caption:'Cambia de contexto sin perder tu progreso',personal:'Mi espacio',team:'Mi equipo',company:'Mi empresa',platform:'Administrar Garciloga',organizations:'Mis organizaciones'},
 en:{heading:'Workspaces',caption:'Switch context without losing your progress',personal:'My space',team:'My team',company:'My company',platform:'Manage Garciloga',organizations:'My organizations'},
 pt:{heading:'Espaços de trabalho',caption:'Mude de contexto sem perder seu progresso',personal:'Meu espaço',team:'Minha equipe',company:'Minha empresa',platform:'Administrar Garciloga',organizations:'Minhas organizações'},
 fr:{heading:'Espaces de travail',caption:'Changez de contexte sans perdre votre progression',personal:'Mon espace',team:'Mon équipe',company:'Mon entreprise',platform:'Administrer Garciloga',organizations:'Mes organisations'}
} as const;

const ICONS:Record<WorkspaceId,string>={
 personal:'person',team:'team',company:'company',platform:'settings'
};

export default function WorkspaceSwitcher({options,selected,onSelect,organizations=[],organizationName}:{options:WorkspaceOption[];selected:WorkspaceId;onSelect:(space:WorkspaceId)=>void;organizations?:{organization_id:string;name:string}[];organizationName?:string}){
 const {locale}=useLanguage();
 const copy=COPY[locale as keyof typeof COPY]??COPY.es;
 if(options.length<=1&&organizations.length<=1)return null;
 return <section className={styles.wrapper} aria-label={copy.heading} data-workspace-switcher="true" data-style="dynamic-glass">
  <div className={styles.heading}>
   <span className={styles.headingIcon} aria-hidden="true"><LineIcon kind="modules" size={20}/></span>
   <div className={styles.headingCopy}><strong>{copy.heading}</strong><small>{copy.caption}</small></div>
  </div>
  <div role="group" aria-label={copy.heading} className={styles.options}>
   {options.map(option=>{
    const active=option.id===selected;
    return <Link prefetch={false} className={styles.option} key={option.id}
     data-active={active?'true':'false'}
     href={option.href} aria-current={active?'true':undefined}
     onClick={()=>onSelect(option.id)}>
      <LineIcon kind={ICONS[option.id]} size={20}/>
      <span className={styles.optionLabel}>{copy[option.id]}</span>
      {active&&<span className={styles.selectedMark} aria-hidden="true">✓</span>}
     </Link>;
   })}
  </div>
  {organizations.length>1&&<details className={styles.organizations}>
   <summary>{copy.organizations}{organizationName?' · '+organizationName:''}</summary>
   <div className={styles.organizationList}>{organizations.map(org=><Link prefetch={false}
    key={org.organization_id} href={'/teams/'+encodeURIComponent(org.organization_id)}
    onClick={()=>onSelect('team')}><span translate="no">{org.name}</span></Link>)}</div>
  </details>}
 </section>;
}


/** Header-only workspace control on touch layouts: no oversized workspace cards in the mobile menu. */
export function MobileWorkspaceSwitcher({options,selected,onSelect,organizations=[],organizationName}:{
 options:WorkspaceOption[];selected:WorkspaceId;onSelect:(space:WorkspaceId)=>void;
 organizations?:{organization_id:string;name:string}[];organizationName?:string
}){
 const {locale}=useLanguage();
 const copy=COPY[locale as keyof typeof COPY]??COPY.es;
 const [open,setOpen]=useState(false);
 const container=useRef<HTMLDivElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const panelId=useId();
 const pathname=usePathname();
 useEffect(()=>setOpen(false),[pathname]);
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{
   if(container.current&&!container.current.contains(event.target as Node))setOpen(false);
  };
  const escape=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();setOpen(false);trigger.current?.focus();}
  };
  document.addEventListener('pointerdown',outside);
  document.addEventListener('keydown',escape);
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 if(options.length<=1&&organizations.length<=1)return null;
 const active=options.find(option=>option.id===selected);
 const choose=(space:WorkspaceId)=>{onSelect(space);setOpen(false);};
 return <div ref={container} className={styles.mobileSelector} data-mobile-workspace-selector="true">
   <button type="button" ref={trigger} className={styles.mobileTrigger}
     aria-label={copy.heading+': '+(active?copy[active.id]:copy.personal)}
     aria-expanded={open} aria-controls={panelId}
     title={copy.heading+' · '+(active?copy[active.id]:copy.personal)}
     onClick={()=>setOpen(value=>!value)}>
    <LineIcon kind={ICONS[selected]} size={21}/>
    <span className={styles.mobileIndicator} aria-hidden="true"/>
   </button>
   {open&&<div id={panelId} className={styles.mobilePanel}>
     <div className={styles.mobilePanelHeading}>
      <strong>{copy.heading}</strong>
      <button type="button" className={styles.mobileClose} aria-label={locale==='en'?'Close':locale==='pt'?'Fechar':locale==='fr'?'Fermer':'Cerrar'} onClick={()=>{setOpen(false);trigger.current?.focus();}}>×</button>
     </div>
     <nav aria-label={copy.heading} className={styles.mobileList}>
      {options.map(option=><Link prefetch={false} key={option.id} href={option.href}
        className={styles.mobileItem} data-active={option.id===selected?'true':'false'}
        aria-current={option.id===selected?'page':undefined}
        onClick={()=>choose(option.id)}>
        <LineIcon kind={ICONS[option.id]} size={20}/>
        <span>{copy[option.id]}</span>
        {option.id===selected&&<span className={styles.mobileCheck} aria-hidden="true">✓</span>}
      </Link>)}
     </nav>
     {organizations.length>1&&<details className={styles.mobileOrganizations}>
       <summary>{copy.organizations}{organizationName?' · '+organizationName:''}</summary>
       <div className={styles.mobileOrganizationList}>{organizations.map(org=><Link
         prefetch={false} key={org.organization_id} href={'/teams/'+encodeURIComponent(org.organization_id)}
         onClick={()=>choose('team')}><span translate="no">{org.name}</span></Link>)}</div>
     </details>}
   </div>}
 </div>;
}
