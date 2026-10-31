"use client";
import Link from 'next/link';
import {useLanguage} from './localization/provider';
import type {WorkspaceId,WorkspaceOption} from '../../lib/navigation-workspaces';
import styles from './workspace-switcher.module.css';
const COPY={
 es:{heading:'Espacios de trabajo',caption:'Cambia de contexto sin perder tu progreso',personal:'Mi espacio',team:'Mi equipo',company:'Mi empresa',platform:'Administrar Garciloga',organizations:'Mis organizaciones'},
 en:{heading:'Workspaces',caption:'Switch context without losing your progress',personal:'My space',team:'My team',company:'My company',platform:'Manage Garciloga',organizations:'My organizations'},
 pt:{heading:'Espaços de trabalho',caption:'Mude de contexto sem perder seu progresso',personal:'Meu espaço',team:'Minha equipe',company:'Minha empresa',platform:'Administrar Garciloga',organizations:'Minhas organizações'},
 fr:{heading:'Espaces de travail',caption:'Changez de contexte sans perdre votre progression',personal:'Mon espace',team:'Mon équipe',company:'Mon entreprise',platform:'Administrer Garciloga',organizations:'Mes organisations'}
} as const;
export default function WorkspaceSwitcher({options,selected,onSelect,organizations=[],organizationName}:{options:WorkspaceOption[];selected:WorkspaceId;onSelect:(space:WorkspaceId)=>void;organizations?:{organization_id:string;name:string}[];organizationName?:string}){
 const {locale}=useLanguage();
 const copy=COPY[locale as keyof typeof COPY]??COPY.es;
 if(options.length<=1&&organizations.length<=1)return null;
 return <section className={styles.wrapper} aria-label={copy.heading} data-workspace-switcher="true">
  <div className={styles.heading}><strong>{copy.heading}</strong><small>{copy.caption}</small></div>
  <div role="group" aria-label={copy.heading} className={styles.options}>
   {options.map(option=><Link prefetch={false} className={styles.option} key={option.id}
    data-active={option.id===selected?'true':'false'}
    href={option.href} aria-current={option.id===selected?'true':undefined}
    onClick={()=>onSelect(option.id)}>{copy[option.id]}</Link>)}
  </div>
  {organizations.length>1&&<details className={styles.organizations}>
   <summary>{copy.organizations}{organizationName?' · '+organizationName:''}</summary>
   <div className={styles.organizationList}>{organizations.map(org=><Link prefetch={false}
    key={org.organization_id} href={'/teams/'+encodeURIComponent(org.organization_id)}
    onClick={()=>onSelect('team')}><span translate="no">{org.name}</span></Link>)}</div>
  </details>}
 </section>;
}
