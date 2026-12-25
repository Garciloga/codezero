'use client';
import LocalizedClient from './localization/client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import LineIcon from './line-icon';
import {activeDestination,navigationPath,orbitGroupIcon,type NavigationGroup} from '../../lib/orbit-navigation';
import styles from './orbit-navigation.module.css';

export function OrbitModule({group,active,path,accountKey,compact=false,onExpand,children}:{group:NavigationGroup;active:boolean;path:string;accountKey:string;compact?:boolean;onExpand?:()=>void;children:React.ReactNode}){
 const storageKey='garciloga.orbit.modules.v1:'+accountKey+':'+group.title;
 const [state,setState]=useState({key:storageKey,open:active});
 const open=state.key===storageKey?state.open:active;
 // Restore without writing: native details toggle also fires for hydration and prop updates.
 useEffect(()=>{try{setState({key:storageKey,open:active||localStorage.getItem(storageKey)==='1'});}catch{setState({key:storageKey,open:active});}},[storageKey,path,active]);
 return <LocalizedClient><details className={'vivo-navigation-group '+styles.module} open={open}>
  <summary title={group.title} aria-label={group.title} data-active={active} onClick={event=>{
   // Summary click covers pointer, Enter and Space. Only this user action persists state.
   event.preventDefault();
   if(compact&&window.matchMedia('(min-width: 901px)').matches){
    setState({key:storageKey,open:true});
    try{localStorage.setItem(storageKey,'1');}catch{}
    onExpand?.();
    return;
   }
   const next=!open;setState({key:storageKey,open:next});
   try{localStorage.setItem(storageKey,next?'1':'0');}catch{}
  }}><span className={styles.groupIcon}><LineIcon kind={orbitGroupIcon(group.title)} size={20}/></span><span className={styles.groupLabel}>{group.title}</span></summary>{children}
 </details></LocalizedClient>;
}
export function OrbitContext({groups,path}:{groups:NavigationGroup[];path:string}){
 const active=activeDestination(groups,path);
 const tabsRef=useRef<HTMLElement>(null);
 useEffect(()=>{
  const tabs=tabsRef.current;
  if(!tabs||!window.matchMedia('(max-width: 900px)').matches)return;
  const current=tabs.querySelector<HTMLAnchorElement>('a[aria-current="page"]');
  if(!current)return;
  const bounds=tabs.getBoundingClientRect(),item=current.getBoundingClientRect();
  // Horizontal-only: avoid scrollIntoView moving the whole document under the mobile header.
  if(item.left<bounds.left||item.right>bounds.right){
   const left=tabs.scrollLeft+item.left-bounds.left-(tabs.clientWidth-current.clientWidth)/2;
   tabs.scrollTo({left:Math.max(0,left),behavior:'auto'});
  }
 },[path,active?.group,active?.item[1]]);
 // The desktop keeps the full contextual route; mobile hides it with a media query.
 if(!active)return null;
 return <LocalizedClient><div className={styles.context} data-orbit-context="navigation">
  <nav className={styles.breadcrumbs} aria-label="Ruta de navegación">
   <Link prefetch={false} href="/inicio">Inicio</Link><span aria-hidden="true">/</span>
   <span>{active.group}</span><span aria-hidden="true">/</span><span aria-current="page">{active.item[0]}</span>
  </nav>
  <nav ref={tabsRef} className={styles.tabs} aria-label={'Navegación de '+active.group}>
   {groups.find(g=>g.title===active.group)?.items.map(([label,href,icon])=><Link prefetch={false} key={href} href={href}
    aria-current={navigationPath(active.item[1])===navigationPath(href)?'page':undefined}><LineIcon kind={icon}/>{label}</Link>)}
  </nav>
 </div></LocalizedClient>;
}
