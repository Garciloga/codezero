'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import LineIcon from './line-icon';
import {activeDestination,navigationPath,type NavigationGroup} from '../../lib/orbit-navigation';
import styles from './orbit-navigation.module.css';

export function OrbitModule({group,active,path,accountKey,children}:{group:NavigationGroup;active:boolean;path:string;accountKey:string;children:React.ReactNode}){
 const storageKey='garciloga.orbit.modules.v1:'+accountKey+':'+group.title;
 const [state,setState]=useState({key:storageKey,open:active});
 const open=state.key===storageKey?state.open:active;
 // Restore without writing: native details toggle also fires for hydration and prop updates.
 useEffect(()=>{try{setState({key:storageKey,open:active||localStorage.getItem(storageKey)==='1'});}catch{setState({key:storageKey,open:active});}},[storageKey,path,active]);
 return <details className={'vivo-navigation-group '+styles.module} open={open}>
  <summary title={group.title} aria-label={group.title} data-active={active} onClick={event=>{
   // Summary click covers pointer, Enter and Space. Only this user action persists state.
   event.preventDefault();const next=!open;setState({key:storageKey,open:next});
   try{localStorage.setItem(storageKey,next?'1':'0');}catch{}
  }}>{group.title}</summary>{children}
 </details>;
}
export function OrbitContext({groups,path}:{groups:NavigationGroup[];path:string}){
 const active=activeDestination(groups,path);if(!active)return null;
 return <div className={styles.context}>
  <nav className={styles.breadcrumbs} aria-label="Ruta de navegación">
   <Link prefetch={false} href="/inicio">Inicio</Link><span aria-hidden="true">/</span>
   <span>{active.group}</span><span aria-hidden="true">/</span><span aria-current="page">{active.item[0]}</span>
  </nav>
  <nav className={styles.tabs} aria-label={'Navegación de '+active.group}>
   {groups.find(g=>g.title===active.group)?.items.map(([label,href,icon])=><Link prefetch={false} key={href} href={href}
    aria-current={navigationPath(active.item[1])===navigationPath(href)?'page':undefined}><LineIcon kind={icon}/>{label}</Link>)}
  </nav>
 </div>;
}
