'use client';
import {Fragment,useCallback,useEffect,useId,useLayoutEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import Link from 'next/link';
import LineIcon from './line-icon';
import ProfileAvatar from './profile-avatar';
import SignOutButton from './signout-button';
import {useLanguage} from './localization/provider';
import {activeDestination,orbitGroupIcon,orbitItemIcon,type NavigationGroup} from '../../lib/orbit-navigation';
import {glassModuleName,glassSections} from '../../lib/glass-sidebar';
import type {WorkspaceId,WorkspaceOption} from '../../lib/navigation-workspaces';
import styles from './glass-sidebar.module.css';

/**
 * Desktop-only navigation («cristal flotante»). The phone header and menu keep
 * using .vivo-sidebar; CSS shows one or the other with the same media query.
 * Presentation only: every destination arrives already filtered by permissions.
 */
type Locale='es'|'en'|'pt'|'fr';
const COPY={
 es:{nav:'Navegación principal',collapse:'Compactar menú lateral',expand:'Expandir menú lateral',spaces:'Espacios de trabajo',account:'Abrir mi cuenta',settings:'Cuenta y ayuda',explore:'Explorar la suite',organizations:'Mis organizaciones',news:'Hay novedades',solutions:'Soluciones',products:'Productos',positions:'Posiciones',plans:'Planes'},
 en:{nav:'Main navigation',collapse:'Collapse side menu',expand:'Expand side menu',spaces:'Workspaces',account:'Open my account',settings:'Account and help',explore:'Explore the suite',organizations:'My organizations',news:'There is news',solutions:'Solutions',products:'Products',positions:'Positions',plans:'Plans'},
 pt:{nav:'Navegação principal',collapse:'Compactar menu lateral',expand:'Expandir menu lateral',spaces:'Espaços de trabalho',account:'Abrir minha conta',settings:'Conta e ajuda',explore:'Explorar a suite',organizations:'Minhas organizações',news:'Há novidades',solutions:'Soluções',products:'Produtos',positions:'Cargos',plans:'Planos'},
 fr:{nav:'Navigation principale',collapse:'Réduire le menu latéral',expand:'Développer le menu latéral',spaces:'Espaces de travail',account:'Ouvrir mon compte',settings:'Compte et aide',explore:'Découvrir la suite',organizations:'Mes organisations',news:'Il y a des nouveautés',solutions:'Solutions',products:'Produits',positions:'Métiers',plans:'Offres'},
} as const;
const SPACES:Record<Locale,Record<WorkspaceId,[short:string,full:string]>>={
 es:{personal:['Personal','Mi espacio'],team:['Equipo','Mi equipo'],company:['Empresa','Mi empresa'],platform:['Admin','Administrar Garciloga']},
 en:{personal:['Personal','My space'],team:['Team','My team'],company:['Company','My company'],platform:['Admin','Manage Garciloga']},
 pt:{personal:['Pessoal','Meu espaço'],team:['Equipe','Minha equipe'],company:['Empresa','Minha empresa'],platform:['Admin','Administrar Garciloga']},
 fr:{personal:['Perso','Mon espace'],team:['Équipe','Mon équipe'],company:['Société','Mon entreprise'],platform:['Admin','Administrer Garciloga']},
};
const SPACE_ICONS:Record<WorkspaceId,string>={personal:'person',team:'team',company:'company',platform:'settings'};
const EXPLORE=[['Overview','/overview'],['solutions','/soluciones'],['products','/productos'],['Garciloga Talent','/garciloga-talent'],['positions','/posiciones'],['plans','/planes']] as const;

/** Panel beside (or above) the bar. `anchor` is its offset from the bar's top edge. */
type Panel={key:string;anchor:number;hover:boolean};
const ACCOUNT='account',WORKSPACES='spaces';
const HOVER_IN=90,HOVER_OUT=160;

export default function GlassSidebar({groups,path,compact,onToggle,search,spaces,currentSpace,onSpace,name,avatarVersion,userId,plan,position,organizationName,scope,organizations,companyBrand,unreadNews}:{
 groups:NavigationGroup[];path:string;compact:boolean;onToggle:()=>void;search:ReactNode;
 spaces:WorkspaceOption[];currentSpace:WorkspaceId;onSpace:(space:WorkspaceId)=>void;
 name:string;avatarVersion?:string|null;userId?:string;plan:string;
 position?:string|null;organizationName?:string;scope?:string;
 organizations:{organization_id:string;name:string}[];companyBrand?:ReactNode;unreadNews:boolean;
}){
 const {locale,t}=useLanguage();
 const copy=COPY[locale as Locale]??COPY.es,spaceNames=SPACES[locale as Locale]??SPACES.es;
 const current=activeDestination(groups,path);
 const {sections,account}=glassSections(groups,locale);
 const base=useId();
 const bar=useRef<HTMLElement>(null),glow=useRef<HTMLSpanElement>(null),panelBox=useRef<HTMLDivElement>(null);
 const toggle=useRef<HTMLButtonElement>(null),trigger=useRef<HTMLElement|null>(null);
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 // One open module at a time keeps the list short; navigating opens the current one.
 const [opened,setOpened]=useState<string|null>(current?.group??null);
 useEffect(()=>{setOpened(current?.group??null);},[current?.group,path]);
 const [panel,setPanel]=useState<Panel|null>(null);
 // The width only animates after a person asks for it, never while restoring the preference.
 const [animated,setAnimated]=useState(false);
 const refocus=useRef(false);
 const close=useCallback((restore=false)=>{
  clearTimeout(timer.current);setPanel(null);
  if(restore)trigger.current?.focus({preventScroll:true});
 },[]);
 useEffect(()=>{close();},[path,compact,close]);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 useEffect(()=>{if(refocus.current){refocus.current=false;toggle.current?.focus({preventScroll:true});}},[compact]);
 const change=()=>{setAnimated(true);refocus.current=true;onToggle();};

 const show=(key:string,element:HTMLElement,hover:boolean)=>{
  clearTimeout(timer.current);trigger.current=element;
  const top=bar.current?.getBoundingClientRect().top??0;
  setPanel({key,anchor:element.getBoundingClientRect().top-top,hover});
 };
 /** Hover opens after a short pause; moving between modules with a panel open is immediate. */
 const hoverIn=(key:string)=>(event:React.PointerEvent<HTMLElement>)=>{
  if(!compact||event.pointerType!=='mouse'||(panel&&!panel.hover))return;
  const element=event.currentTarget;clearTimeout(timer.current);
  if(panel)show(key,element,true);else timer.current=setTimeout(()=>show(key,element,true),HOVER_IN);
 };
 const hoverOut=(event:React.PointerEvent<HTMLElement>)=>{
  if(event.pointerType!=='mouse')return;
  clearTimeout(timer.current);
  if(!panel||panel.hover)timer.current=setTimeout(()=>setPanel(null),HOVER_OUT);
 };
 const press=(key:string)=>(event:React.MouseEvent<HTMLElement>)=>{
  if(panel?.key===key&&!panel.hover){close();return;}
  show(key,event.currentTarget,false);
 };
 // Keep the panel inside the viewport and hand it the focus when it was opened on purpose.
 const panelKey=panel?.key,pinned=panel?!panel.hover:false;
 useLayoutEffect(()=>{
  const box=panelBox.current,host=bar.current;if(!box||!host||!panel)return;
  const available=host.clientHeight-box.offsetHeight-14;
  box.style.top=Math.max(14,Math.min(panel.anchor-6,available))+'px';
  if(pinned)box.querySelector<HTMLElement>('a,button')?.focus({preventScroll:true});
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[panelKey,pinned,panel?.anchor]);
 useEffect(()=>{
  if(!panelKey)return;
  const outside=(event:PointerEvent)=>{
   const target=event.target as Node;
   if(!panelBox.current?.contains(target)&&!trigger.current?.contains(target))close();
  };
  const escape=(event:KeyboardEvent)=>{
   if(event.key!=='Escape')return;
   event.preventDefault();event.stopPropagation();
   close(Boolean(panelBox.current?.contains(document.activeElement)));
  };
  document.addEventListener('pointerdown',outside);
  document.addEventListener('keydown',escape,true);
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape,true);};
 },[panelKey,close]);
 const moveGlow=(event:React.PointerEvent<HTMLElement>)=>{
  if(event.pointerType!=='mouse'||!glow.current)return;
  const box=event.currentTarget.getBoundingClientRect();
  glow.current.style.transform=`translate(${event.clientX-box.left-130}px,${event.clientY-box.top-130}px)`;
 };

 const link=([label,href,icon]:string[])=><Link prefetch={false} key={href} href={href} className={styles.link}
   onClick={()=>close()} aria-current={current?.item[1]===href?'page':undefined}>
   <LineIcon kind={orbitItemIcon(label,icon)} size={16}/><span>{t(label)}</span>
   {href==='/news'&&unreadNews&&<i className={styles.dot} role="img" aria-label={copy.news}/>}
  </Link>;
 const spaceLink=(option:WorkspaceOption)=><Link prefetch={false} key={option.id} href={option.href} className={styles.link}
   onClick={()=>{onSpace(option.id);close();}} aria-current={option.id===currentSpace?'true':undefined}>
   <LineIcon kind={SPACE_ICONS[option.id]} size={16}/><span>{spaceNames[option.id][1]}</span></Link>;

 const module=(group:NavigationGroup)=>{
  const title=glassModuleName(group.title,locale),active=current?.group===group.title;
  const icon=<span className={styles.icon}><LineIcon kind={group.title==='TALENT'?'opportunities':orbitGroupIcon(group.title)} size={20}/></span>;
  const hover={onPointerEnter:hoverIn(group.title),onPointerLeave:hoverOut};
  if(group.items.length===1)return <li key={group.title}>
   <Link prefetch={false} href={group.items[0][1]} className={styles.module} data-active={active} {...hover}
    aria-label={compact?title:undefined} aria-current={active?'page':undefined}>{icon}<span className={styles.label}>{title}</span></Link></li>;
  const open=!compact&&opened===group.title,id=base+group.title;
  return <li key={group.title}>
   <button type="button" className={styles.module} data-active={active} {...hover}
    aria-label={compact?title:undefined} aria-expanded={compact?panel?.key===group.title:open} aria-controls={compact?base+'panel':id}
    onClick={compact?press(group.title):()=>setOpened(open?null:group.title)}>
    {icon}<span className={styles.label}>{title}</span><span className={styles.chevron}><LineIcon kind="navigate" size={16}/></span>
   </button>
   <div className={styles.fold} data-open={open} id={id} inert={!open}><div><div className={styles.tree}>{group.items.map(link)}</div></div></div>
  </li>;
 };

 const panelGroup=groups.find(group=>group.title===panel?.key);
 const selected=spaces.find(option=>option.id===currentSpace)??spaces[0];
 return <aside ref={bar} className={styles.bar} data-glass-sidebar="desktop" data-compact={compact} data-animated={animated} onPointerMove={moveGlow}>
  <div className={styles.shine} aria-hidden="true"><span ref={glow}/></div>
  <div className={styles.inner}>
   <div className={styles.brand}>
    {compact?<button ref={toggle} type="button" className={styles.mark} onClick={change} aria-label={copy.expand} title={copy.expand} aria-expanded="false">
      <img src="/brand-g.svg" alt="" width={28} height={28}/><span className={styles.markOpen}><LineIcon kind="expand-sidebar" size={20}/></span>
     </button>:<>
     <Link prefetch={false} className={styles.home} href="/inicio" aria-label="Garciloga"><span className={styles.mark}><img src="/brand-g.svg" alt="" width={28} height={28}/></span><b translate="no">Garciloga</b></Link>
     <button ref={toggle} type="button" className={styles.collapse} onClick={change} aria-label={copy.collapse} title={copy.collapse} aria-expanded="true"><LineIcon kind="collapse-sidebar" size={20}/></button>
    </>}
   </div>
   {companyBrand&&!compact&&<div className={styles.company}>{companyBrand}</div>}
   {spaces.length>1&&(compact?<button type="button" className={styles.space} aria-label={copy.spaces+': '+spaceNames[selected.id][1]}
      aria-expanded={panel?.key===WORKSPACES} aria-controls={base+'panel'} onPointerEnter={hoverIn(WORKSPACES)} onPointerLeave={hoverOut} onClick={press(WORKSPACES)}>
      <LineIcon kind={SPACE_ICONS[selected.id]} size={20}/></button>
     :<div className={styles.spaces} role="group" aria-label={copy.spaces}>{spaces.map(option=><Link prefetch={false} key={option.id} href={option.href}
      aria-current={option.id===currentSpace?'true':undefined} aria-label={spaceNames[option.id][1]} title={spaceNames[option.id][1]} onClick={()=>onSpace(option.id)}>
      <LineIcon kind={SPACE_ICONS[option.id]} size={16}/><span>{spaceNames[option.id][0]}</span></Link>)}</div>)}
   <div className={styles.search}>{search}</div>
   <nav className={styles.nav} aria-label={copy.nav} onScroll={()=>{if(panel&&panel.key!==ACCOUNT)close();}}>
    {sections.map((section,index)=><Fragment key={section.id}>
     {section.title&&<h2 className={styles.section} data-first={index===0} id={base+section.id}><span>{section.title}</span></h2>}
     <ul aria-labelledby={section.title?base+section.id:undefined}>{section.groups.map(module)}</ul>
    </Fragment>)}
   </nav>
   <button type="button" className={styles.account} aria-label={copy.account+': '+name} aria-expanded={panel?.key===ACCOUNT} aria-controls={base+'panel'} onClick={press(ACCOUNT)}>
    <ProfileAvatar name={name} version={avatarVersion} userId={userId}/>
    <span className={styles.person}><strong translate="no">{name}</strong><small>{position?<span translate="no">{position}</span>:plan}{organizationName&&<> · <span translate="no">{organizationName}</span></>}</small></span>
    {unreadNews&&<i className={styles.dot} role="img" aria-label={copy.news}/>}
    <span className={styles.chevron}><LineIcon kind="navigate" size={16}/></span>
   </button>
  </div>
  {panel&&<div ref={panelBox} key={panel.key} id={base+'panel'} className={styles.panel} data-kind={panel.key===ACCOUNT?'account':'module'} data-tip={panelGroup?.items.length===1||undefined}
   style={{'--from':panel.key===ACCOUNT?'100%':'20px'} as CSSProperties}
   onPointerEnter={()=>clearTimeout(timer.current)} onPointerLeave={hoverOut}
   onBlur={event=>{if(event.relatedTarget instanceof Node&&!event.currentTarget.contains(event.relatedTarget))close();}}>
   {panel.key===ACCOUNT?<>
     <div className={styles.card}><strong translate="no">{name}</strong><small>{organizationName&&<><span translate="no">{organizationName}</span> · </>}{plan}</small>{scope&&<p>{t(scope)}</p>}</div>
     <p className={styles.panelTitle}>{copy.settings}</p>
     <div className={styles.columns}>{account?.items.map(link)}</div>
     {organizations.length>1&&<><p className={styles.panelTitle}>{copy.organizations}</p><div className={styles.columns}>{organizations.map(org=><Link prefetch={false} key={org.organization_id} className={styles.link}
       href={'/teams/'+encodeURIComponent(org.organization_id)} onClick={()=>{onSpace('team');close();}}><LineIcon kind="company" size={16}/><span translate="no">{org.name}</span></Link>)}</div></>}
     <details className={styles.explore}><summary><LineIcon kind="modules" size={16}/><span>{copy.explore}</span><span className={styles.chevron}><LineIcon kind="navigate" size={16}/></span></summary>
      <div className={styles.columns}>{EXPLORE.map(([label,href])=><Link prefetch={false} key={href} href={href} className={styles.link} onClick={()=>close()}><span>{label in copy?copy[label as keyof typeof copy]:label}</span></Link>)}</div></details>
     <SignOutButton placement="profile"/>
    </>
    :panel.key===WORKSPACES?<><p className={styles.panelTitle}>{copy.spaces}</p>{spaces.map(spaceLink)}</>
    :panelGroup&&<><p className={styles.panelTitle}>{glassModuleName(panelGroup.title,locale)}</p>{panelGroup.items.length>1&&panelGroup.items.map(link)}</>}
  </div>}
 </aside>;
}
