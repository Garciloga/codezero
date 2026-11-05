'use client';

import {useState, type FormEvent} from 'react';
import type {DirectDraftResult,DirectNetwork} from '../../../../lib/nara-copilot/direct-publishing.mjs';
import styles from './copilot.module.css';

const channels:readonly {key:DirectNetwork;label:string}[]=[
  {key:'linkedin',label:'LinkedIn · Empresa'},
  {key:'facebook',label:'Facebook · Página'},
  {key:'instagram',label:'Instagram · Profesional'},
  {key:'tiktok',label:'TikTok'},
];
const messages:Record<string,string>={
  INVALID_NETWORK:'Selecciona una red compatible.',
  INVALID_CAPTION:'Escribe un texto de 1 a 2,200 caracteres.',
  SENSITIVE_CONTENT:'El texto parece contener una credencial. Elimina secretos y vuelve a validarlo.',
  INVALID_MEDIA_URL:'La imagen o video debe ser una URL HTTPS pública de garciloga.com con formato PNG, JPG, WebP, MP4 o MOV, sin credenciales.',
  MEDIA_REQUIRED:'Esta red necesita una imagen o un video alojado públicamente.',
  INVALID_SCHEDULE:'La fecha debe usar ISO 8601 con zona horaria y estar entre 15 minutos y 90 días en el futuro.',
};
const errors:Record<string,string>={
  UNTRUSTED_ORIGIN:'La solicitud no procede de un origen autorizado.',
  UNAUTHORIZED:'Necesitas una sesión válida.',
  FORBIDDEN:'Este módulo está reservado al propietario de Garciloga.',
  RATE_LIMIT:'Se alcanzó el límite temporal de validaciones.',
  RATE_LIMIT_UNAVAILABLE:'La validación temporal no está disponible.',
  INVALID_BODY:'La solicitud tiene un formato no válido.',
};
export default function DirectPublishingPreflight(){
  const [network,setNetwork]=useState<DirectNetwork>('linkedin');
  const [caption,setCaption]=useState('');
  const [mediaUrl,setMediaUrl]=useState('');
  const [scheduledAt,setScheduledAt]=useState('');
  const [pending,setPending]=useState(false);
  const [result,setResult]=useState<DirectDraftResult|null>(null);
  const [error,setError]=useState('');
  async function inspect(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(pending)return;
    setPending(true);setResult(null);setError('');
    try{
      const response=await fetch('/api/admin/marketing/copilot/preflight',{
        method:'POST',
        credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        cache:'no-store',
        body:JSON.stringify({network,caption,mediaUrl,scheduledAt}),
      });
      const data:unknown=await response.json();
      if(!response.ok){
        const code=typeof data==='object'&&data!==null&&'error' in data&&typeof data.error==='string'?data.error:'UNAVAILABLE';
        setError(errors[code]??'No se pudo comprobar el borrador.');
        return;
      }
      if(typeof data==='object'&&data!==null&&'validDraft' in data&&'canPublish' in data&&data.canPublish===false){
        setResult(data as DirectDraftResult);
      }else setError('El servidor devolvió una respuesta inesperada.');
    }catch{setError('Error de comunicación. Vuelve a intentar la validación.');}
    finally{setPending(false);}
  }
  return <section className={styles.workspace} aria-labelledby="copilot-preflight-title">
    <div className={styles.headline}>
      <div>
        <p className={styles.eyebrow}>Fase 1 · Inspección segura</p>
        <h2 id="copilot-preflight-title">Prepara una publicación directa</h2>
        <p>Este control valida los requisitos iniciales de cada red, pero no guarda, programa ni envía publicaciones.</p>
      </div>
      <span className={styles.status}>MODO SEGURO · SIN PUBLICAR</span>
    </div>
    <form onSubmit={inspect} className={styles.form}>
      <label>Destino
        <select value={network} onChange={event=>{setNetwork(event.target.value as DirectNetwork);setResult(null);}}>
          {channels.map(channel=><option key={channel.key} value={channel.key}>{channel.label}</option>)}
        </select>
      </label>
      <label>Texto de publicación
        <textarea value={caption} onChange={event=>{setCaption(event.target.value);setResult(null);}} rows={6} maxLength={2200} placeholder="Comparte una experiencia sobre el mapa de decisiones, competencias o desarrollo profesional…" required/>
        <span className={styles.help}>{caption.length}/2,200 caracteres · Evita información confidencial y promesas no verificadas</span>
      </label>
      <label>URL pública de imagen o video <span className={styles.optional}>(cuando aplique)</span>
        <input type="url" value={mediaUrl} onChange={event=>{setMediaUrl(event.target.value);setResult(null);}} placeholder="https://garciloga.com/api/marketing/media/…png"/>
        <span className={styles.help}>En esta etapa se admiten medios bajo el dominio propio de Garciloga. No se descargan ni transmiten.</span>
      </label>
      <label>Fecha programada con zona horaria
        <input type="text" value={scheduledAt} onChange={event=>{setScheduledAt(event.target.value);setResult(null);}} placeholder="AAAA-MM-DDTHH:mm:ss-06:00" autoComplete="off" required/>
        <span className={styles.help}>Ejemplo de formato: 2026-12-10T17:00:00-06:00 · Hora Ciudad de México</span>
      </label>
      <div className={styles.actions}>
        <button type="submit" disabled={pending} className="btn">{pending?'Comprobando…':'Validar borrador'}</button>
        <span className={styles.help}>Sin OAuth, sin anuncios y sin cobros.</span>
      </div>
    </form>
    {error&&<div role="alert" className={styles.problem}>{error}</div>}
    {result&&<div className={styles.report} role="status" aria-live="polite">
      <h3>{result.validDraft?'Borrador válido · conexión oficial pendiente':'El borrador requiere ajustes'}</h3>
      {result.issues.length>0&&<ul>{result.issues.map(issue=><li key={issue}>{messages[issue]??'Corrige este campo.'}</li>)}</ul>}
      {result.permission&&<p><strong>Autorización necesaria:</strong> {result.permission}.</p>}
      {result.provider&&<p><strong>Publicación futura:</strong> API oficial de {result.provider}.</p>}
      <p><strong>Acciones ejecutadas:</strong> ninguna. No se guardó ni publicó contenido; las conexiones directas todavía no están habilitadas.</p>
    </div>}
  </section>;
}
