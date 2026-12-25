'use client';
import LocalizedClient from "../localization/client";
import {useState} from 'react';
import styles from './team-sharing.module.css';
import type {VisibilityOption} from '../../../lib/team-peer-visibility-server';
import { Button } from "../../ui";

function VisibilityControls({
 organizationId,options,
}:{organizationId:string;options:VisibilityOption[]}){
 const [items,setItems]=useState(options);
 const [busy,setBusy]=useState<string|null>(null);
 const [notice,setNotice]=useState('');
 async function change(team:VisibilityOption){
   if(busy)return;
   setBusy(team.id);setNotice('');
   try {
     const response=await fetch('/api/teams/peer-progress/visibility',{
       method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
       body:JSON.stringify({organization_id:organizationId,team_id:team.id,enabled:!team.enabled}),
     });
     const json=await response.json() as {enabled?:boolean};
     if(!response.ok||typeof json.enabled!=='boolean')throw Error('UNAVAILABLE');
     setItems(previous=>previous.map(t=>t.id===team.id?{...t,enabled:json.enabled!}:t));
     setNotice('Visibilidad actualizada para '+team.name+'.');
   }catch {setNotice('No se pudo modificar la visibilidad. Verifica permisos e inténtalo de nuevo.');}
   finally {setBusy(null);}
 }
 if(!options.length)return null;
 return <LocalizedClient><section className={"gx-sharing-admin "+styles.controls} aria-labelledby="gx-sharing-title">
   <h2 id="gx-sharing-title">Tarjetas de progreso entre compañeros</h2>
   <p>Apagadas por defecto. Cada equipo verá solo foto y porcentaje; nunca decisiones, árbol Prisma, evidencia ni resultados detallados. Puedes desactivarlo de nuevo.</p>
   <ul>{items.map(team=><li key={team.id}>
     <span>{team.name}</span>
     <Button variant="secondary" disabled={busy!==null} onClick={()=>void change(team)} aria-label={(team.enabled?'Desactivar':'Activar')+' tarjetas para '+team.name} aria-pressed={team.enabled}>
       {busy===team.id?'Guardando…':team.enabled?'Desactivar':'Activar'}
     </Button>
     <small>{team.enabled?'Visible para integrantes':'Privado'}</small>
   </li>)}</ul>
   <p role="status" aria-live="polite">{notice}</p>
 </section></LocalizedClient>;
}


/** Reset transient state when the server changes the authorized scope/options.
 * Responses belonging to the previous mounted scope cannot update the new one. */
export default function TeamPeerVisibilityControl(props:{organizationId:string;options:VisibilityOption[]}){
 const revision=JSON.stringify([props.organizationId,props.options.map(team=>[team.id,team.name,team.enabled])]);
 return <LocalizedClient><VisibilityControls key={revision} {...props}/></LocalizedClient>;
}
