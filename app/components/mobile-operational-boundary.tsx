"use client";
import {useSyncExternalStore,type ReactNode} from 'react';
import Link from 'next/link';
import {useLanguage} from './localization/provider';
import {MOBILE_OPERATIONAL_QUERY,isWebOnlyMobileDestination} from '../../lib/mobile-operational-navigation';

function subscribe(callback:()=>void){
 const query=window.matchMedia(MOBILE_OPERATIONAL_QUERY);
 query.addEventListener('change',callback);
 return ()=>query.removeEventListener('change',callback);
}
const snapshot=()=>window.matchMedia(MOBILE_OPERATIONAL_QUERY).matches;
const serverSnapshot=()=>false;
export function useOperationalMobile(){return useSyncExternalStore(subscribe,snapshot,serverSnapshot);}

const COPY={
 es:{title:'Disponible en la versión web',description:'Esta herramienta administrativa está diseñada para una pantalla de escritorio. Puedes seguir usando tus funciones diarias desde este dispositivo.',back:'Volver a mi espacio'},
 en:{title:'Available on desktop web',description:'This administrative tool is designed for a desktop screen. Your daily tasks remain available on this device.',back:'Back to my space'},
 pt:{title:'Disponível na versão web',description:'Esta ferramenta administrativa foi projetada para uma tela de computador. Suas tarefas diárias continuam disponíveis neste dispositivo.',back:'Voltar ao meu espaço'},
 fr:{title:'Disponible sur la version web',description:'Cet outil administratif est conçu pour un écran d’ordinateur. Vos tâches quotidiennes restent disponibles sur cet appareil.',back:'Retour à mon espace'},
} as const;

export function MobileOperationalBoundary({path,home,children}:{path:string;home:string;children:ReactNode}){
 const mobile=useOperationalMobile();
 const {locale}=useLanguage();
 const copy=COPY[locale as keyof typeof COPY]??COPY.es;
 const href=path+(mobile?window.location.search:'');
 if(!mobile||!isWebOnlyMobileDestination(href))return <>{children}</>;
 return <section role="region" aria-labelledby="mobile-web-only-title" style={{padding:'24px',maxWidth:560,margin:'24px auto',display:'grid',gap:16}}>
  <h1 id="mobile-web-only-title">{copy.title}</h1><p>{copy.description}</p><Link prefetch={false} href={home}>{copy.back}</Link>
 </section>;
}
