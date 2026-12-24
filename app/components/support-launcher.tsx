'use client';

import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useLanguage} from './localization/provider';
import LineIcon from './line-icon';
import QuickActions from '../horizonte/quick-actions';
import {quickActionsCopy} from '../../lib/horizonte/quick-actions';
import type {SupportContact} from '../../lib/support-contact.mjs';

import {supportLauncherCopy as copy} from '../../lib/localization/support-launcher-copy';

/** One launcher outside the animated shell. Never creates tickets on opening. */
const TOUCH_MOBILE_QUERY = '(max-width:900px), ((pointer:coarse) and (hover:none) and (max-width:1250px))';
const NARA_KNOWLEDGE_COPY={
  es:{title:'Pregúntale a Nara',detail:'Respuesta inmediata con su fuente, sin abrir un ticket',label:'Pregunta para Nara',placeholder:'Escribe tu pregunta…',submit:'Preguntar a Nara'},
  en:{title:'Ask Nara',detail:'Instant answer with its source, no ticket needed',label:'Question for Nara',placeholder:'Type your question…',submit:'Ask Nara'},
  pt:{title:'Pergunte à Nara',detail:'Resposta imediata com a fonte, sem abrir chamado',label:'Pergunta para a Nara',placeholder:'Escreva sua pergunta…',submit:'Perguntar à Nara'},
  fr:{title:'Demandez à Nara',detail:'Réponse immédiate avec sa source, sans ticket',label:'Question pour Nara',placeholder:'Écrivez votre question…',submit:'Demander à Nara'}
} as const;
export default function SupportLauncher({contact, authenticated, naraKnowledge=false, naraActive=false, quickActions=false}:{contact:SupportContact; authenticated:boolean; quickActions?:boolean; naraKnowledge?:boolean; naraActive?:boolean}) {
  const {locale}=useLanguage();
  const words=copy[locale]??copy.es;
  const naraWords=NARA_KNOWLEDGE_COPY[locale as keyof typeof NARA_KNOWLEDGE_COPY]??NARA_KNOWLEDGE_COPY.es;
  // Keep the Nara launcher hidden until its explicit release flag is enabled.
  const naraEnabled=naraActive&&process.env.NEXT_PUBLIC_NARA_02_ENABLED === 'true';
  const path=usePathname();
  const dialog=useRef<HTMLDialogElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const [host,setHost]=useState<Element|null>(null);
  const [open,setOpen]=useState(false);
  const [obstructed,setObstructed]=useState(false);
  const [dockHeight,setDockHeight]=useState(0);
  const [dockTarget,setDockTarget]=useState<Element|null>(null);

  useEffect(()=>{
    let frame=0;
    let dock:Element|null=null;
    const size=new ResizeObserver(()=>schedule());
    const update=()=>{
      const nextDock=document.querySelector('.garciloga-mobile-tabs');
      if(nextDock!==dock){if(dock)size.unobserve(dock);dock=nextDock;if(dock)size.observe(dock);}
      // Dock the Help button on mobile instead of painting it over page content.
      const slot=document.querySelector('.gx-support-dock-slot');
      const inMobileDock=window.matchMedia(TOUCH_MOBILE_QUERY).matches
        && Boolean(slot);
      setDockTarget(inMobileDock?slot:null);
      const height=dock?.getBoundingClientRect().height??0;
      setDockHeight(height);
      const editing=document.activeElement instanceof HTMLElement && !dialog.current?.contains(document.activeElement)
        && document.activeElement.matches('input,textarea,select,[contenteditable="true"]');
      const otherModal=Array.from(document.querySelectorAll('dialog[open],[aria-modal="true"]'+(matchMedia(TOUCH_MOBILE_QUERY).matches?',.vivo-mobile-navigation[open]':'')))
        .some(node=>node!==dialog.current && node.getClientRects().length>0);
      setObstructed(Boolean(editing||otherModal));
    };
    function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(update);}
    const fullscreen=()=>{dialog.current?.close();setOpen(false);setHost(document.fullscreenElement??document.body);schedule();};
    setHost(document.fullscreenElement??document.body);
    // Only observe modal visibility. Class and child-list changes on the whole
    // dashboard were scheduling layout reads during normal React rendering.
    const observer=new MutationObserver(schedule);
    observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open','aria-modal','hidden']});
    document.addEventListener('toggle',schedule,true);
    document.addEventListener('focusin',schedule);
    document.addEventListener('focusout',schedule);
    document.addEventListener('fullscreenchange',fullscreen);
    window.addEventListener('resize',schedule);
    window.visualViewport?.addEventListener('resize',schedule);
    schedule();
    return ()=>{observer.disconnect();size.disconnect();cancelAnimationFrame(frame);document.removeEventListener('toggle',schedule,true);document.removeEventListener('focusin',schedule);document.removeEventListener('focusout',schedule);document.removeEventListener('fullscreenchange',fullscreen);window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);};
  },[]);

  useEffect(()=>{dialog.current?.close();setOpen(false);
    const next=document.querySelector('.gx-support-dock-slot');
    setDockTarget(window.matchMedia(TOUCH_MOBILE_QUERY).matches&&next?next:null);
  },[path]);
  const close=()=>{dialog.current?.close();setOpen(false);trigger.current?.focus({preventScroll:true});};
  if(!host)return null;
  const mobileDock=host===document.body?dockTarget:null;
  // Pocket: el mismo botón abre primero las acciones rápidas y debajo la ayuda.
  const quick=quickActions&&authenticated&&mobileDock?quickActionsCopy(locale):null;
  const dockLabel=({es:'Soporte',en:'Help',pt:'Ajuda',fr:'Aide'} as const)[locale]??'Soporte';
  const triggerButton=<button ref={trigger} type="button" className="gx-support-trigger" aria-label={quick?.open??words.title} title={quick?.open??words.title}
      aria-haspopup="dialog" aria-expanded={open} aria-controls="garciloga-support-panel" hidden={obstructed}
      onClick={()=>{if(!dialog.current?.open){dialog.current?.showModal();setOpen(true);}}}>
      {quick?<LineIcon kind="add" size={24}/>:<SupportIcon kind="help"/>}
      {mobileDock&&<span>{dockLabel}</span>}
    </button>;
  return <>
    {mobileDock&&createPortal(triggerButton,mobileDock)}
    {createPortal(<div className="gx-support" style={{'--support-dock-height':String(dockHeight)+'px'} as React.CSSProperties}>
    {!mobileDock&&triggerButton}
    <dialog ref={dialog} id="garciloga-support-panel" className="gx-support-panel" data-quick-actions={quick?"true":undefined} aria-labelledby="garciloga-support-title"
      aria-describedby="garciloga-support-intro"
      onClose={()=>setOpen(false)} onClick={event=>{
        if(event.target===event.currentTarget){
          const r=event.currentTarget.getBoundingClientRect();
          if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();
        }
      }}>
      <header className="gx-support-header">
        <div className="gx-support-brand">
          {!quick&&<span className="gx-support-brand-icon"><SupportIcon kind="help"/></span>}
          <div>
            {!quick&&<p className="gx-support-eyebrow">{words.eyebrow}</p>}
            <h2 id="garciloga-support-title">{quick?.title??words.title}</h2>
          </div>
        </div>
        <button type="button" className="gx-support-close" autoFocus aria-label={words.close} onClick={close}>
          <span aria-hidden="true">×</span>
        </button>
      </header>
      {quick&&<><QuickActions locale={locale} onNavigate={close}/><h3 className="gx-support-help">{quick.help}</h3></>}
      <p className="gx-support-intro" id="garciloga-support-intro">{words.intro}</p>
      <nav aria-label={words.title}>
        <div className="gx-support-main-actions">
          {/* Nara answers first, next to the human channels, so common questions do not become tickets. */}
          {naraActive && naraKnowledge && <div className="gx-support-nara">
            <Link prefetch={false} href="/help#nara-conocimiento" className="gx-support-nara-head" onClick={close}>
              <span className="gx-support-nara-avatar" aria-hidden="true">N<img src="/nara-avatar-face.jpg" alt=""/><i/></span>
              <span className="gx-support-action-copy"><strong>{naraWords.title}</strong><small>{naraWords.detail}</small></span>
            </Link>
            {/* Plain GET to /help: Nara asks the typed question there once the page loads. */}
            <form className="gx-support-nara-form" action="/help" method="get" onSubmit={()=>dialog.current?.close()}>
              <label htmlFor="gx-support-nara-q" className="gx-support-sr">{naraWords.label}</label>
              <input id="gx-support-nara-q" name="nara" type="text" maxLength={280} required autoComplete="off" placeholder={naraWords.placeholder}/>
              <button type="submit" aria-label={naraWords.submit}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h14M13 5l7 7-7 7"/></svg>
              </button>
            </form>
          </div>}
          {naraEnabled && <Link prefetch={false} href="/help#nara" className="gx-support-action" onClick={close}>
            <span className="gx-support-action-icon" aria-hidden="true">✦</span>
            <span className="gx-support-action-copy"><strong>Nara</strong><small>{({es:'Asistente de ayuda guiada',en:'Guided support assistant',pt:'Assistente de suporte guiado',fr:'Assistante de support guidée'} as const)[locale] ?? 'Asistente de ayuda guiada'}</small></span>
            <span className="gx-support-action-arrow" aria-hidden="true">→</span>
          </Link>}
          <Link prefetch={false} href={authenticated?'/help/tickets':'/login?next=%2Fhelp%2Ftickets'} className={naraKnowledge?'gx-support-action':'gx-support-action gx-support-action-primary'} onClick={close}>
            <span className="gx-support-action-icon"><SupportIcon kind="ticket"/></span>
            <span className="gx-support-action-copy"><strong>{words.ticket}</strong><small>{words.ticketDetail}</small></span>
            <span className="gx-support-action-arrow" aria-hidden="true">→</span>
          </Link>
          {authenticated?
            <Link prefetch={false} href="/help/tickets" className="gx-support-action" onClick={close}>
              <span className="gx-support-action-icon"><SupportIcon kind="history"/></span>
              <span className="gx-support-action-copy"><strong>{words.history}</strong><small>{words.historyDetail}</small></span>
              <span className="gx-support-action-arrow" aria-hidden="true">→</span>
            </Link>:
            <p className="gx-support-login">{words.login}</p>}
        </div>
        <p className="gx-support-section-label">{words.otherChannels}</p>
        <div className="gx-support-channels">
          {contact.whatsappHref?
            <a className="gx-support-channel" href={contact.whatsappHref} target="_blank" rel="noopener noreferrer" onClick={close}>
              <span className="gx-support-channel-icon"><SupportIcon kind="whatsapp"/></span><span><strong>{words.whatsapp}</strong><small>{words.whatsappDetail}</small></span>
            </a>:
            <p className="gx-support-channel gx-support-unavailable"><span className="gx-support-channel-icon"><SupportIcon kind="whatsapp"/></span><span><strong>{words.whatsapp}</strong><small>{words.missing}</small></span></p>}
          {contact.emailHref?
            <a className="gx-support-channel" href={contact.emailHref} title={contact.email??undefined} aria-label={words.email+': '+contact.email} onClick={close}>
              <span className="gx-support-channel-icon"><SupportIcon kind="email"/></span><span><strong>{words.email}</strong><small className="gx-support-email" translate="no">{(contact.email ?? '').replace(/([@.])/g, '$1\u200B')}</small></span>
            </a>:
            <p className="gx-support-channel gx-support-unavailable"><span className="gx-support-channel-icon"><SupportIcon kind="email"/></span><span><strong>{words.email}</strong><small>{words.missing}</small></span></p>}
        </div>
      </nav>
      <p className="gx-support-footnote">{words.footnote}</p>
    </dialog>
  </div>,host)}
  </>;
}

function SupportIcon({kind}:{kind:'help'|'ticket'|'history'|'whatsapp'|'email'}){
  const common={width:22,height:22,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round' as const,strokeLinejoin:'round' as const,'aria-hidden':true as const};
  if(kind==='help')return <svg {...common}><path d="M4 13v-1a8 8 0 0 1 16 0v1M4 12H3v6h4v-6H4Zm16 0h1v6h-4v-6h3Zm0 6v1a2 2 0 0 1-2 2h-5"/></svg>;
  if(kind==='ticket')return <svg {...common}><path d="M4 5h16v5a2 2 0 0 0 0 4v5H4v-5a2 2 0 0 0 0-4V5Z"/><path d="M12 5v14" strokeDasharray="2 3"/></svg>;
  if(kind==='history')return <svg {...common}><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>;
  if(kind==='whatsapp')return <svg {...common}><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.2A8 8 0 1 1 20 11.5Z"/><path d="M9 8.5c.4 2.8 2.2 4.5 5 5.3l1.2-1.2 1.7.9c-.2 1.2-1.3 2-2.8 1.8-3.2-.6-5.5-2.7-6.2-5.9-.2-1 .6-2.3 1.3-2.4l.8 1.6Z"/></svg>;
  return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>;
}
