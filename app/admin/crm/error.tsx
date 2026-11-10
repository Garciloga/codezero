"use client";
import {useTransition} from 'react';
export default function CrmError({retry}:{retry:()=>void}){
 const [pending,startTransition]=useTransition();
 return <main className="wrap"><section className="ds-state" data-kind="error" role="alert">
  <h1>Harkat no está disponible temporalmente</h1>
  <p>No pudimos cargar la cartera completa. Puedes volver a consultarla.</p>
  <button type="button" className="btn" disabled={pending} onClick={()=>startTransition(retry)}>{pending?'Consultando…':'Reintentar'}</button>
 </section></main>;
}
