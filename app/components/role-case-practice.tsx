"use client";
import LocalizedContent from "./localization/client";

import {useState} from 'react';
import {ROLE_CASES, CASE_RUBRIC, roleReviewGuide} from '../../lib/role-practice-cases';
import {ROLE_WORKFLOWS} from '../../lib/career-role-workflows';
import type {CareerPositionKey} from '../../lib/career-guidance';
import {TARGET_ROLES} from '../../lib/practice-learning';
import { Button, RadioGroup, Select } from "../ui";
export default function RoleCasePractice(){
 const [role,setRole]=useState<string>('technical_cs');const [position,setPosition]=useState<CareerPositionKey>('customer_success');
 const [caseId,setCaseId]=useState<string>(ROLE_CASES[0].id);const [choice,setChoice]=useState<number|null>(null);const [reviewed,setReviewed]=useState(false);
 const active=ROLE_CASES.find(x=>x.id===caseId)!;const guide=roleReviewGuide(position);
 function selectCase(id:string){setCaseId(id);setChoice(null);setReviewed(false);}
 return <LocalizedContent><section id="role-cases" className="card"><span className="pill">CASOS DE TRABAJO</span><h2>Decisiones con consecuencias</h2><p>Casos originales con datos ficticios. Practica un proceso completo y prepara evidencia; no modifica tu avance oficial.</p>
 <Select label="Puesto del caso" value={role} onChange={id=>{setRole(id as typeof role);selectCase(ROLE_CASES.find(x=>x.role===id)!.id);}} options={TARGET_ROLES.map(x=>({ id: x.id, label: x.label }))} />
 <Select label="Caso" value={caseId} onChange={id=>selectCase(id)} options={ROLE_CASES.filter(x=>x.role===role).map(x=>({ id: x.id, label: `${x.stage} · ${x.title}` }))} />
 <h3>{active.title}</h3><p>{active.facts}</p><RadioGroup label="¿Cómo actuarías primero?" name="case-choice" value={choice===null?undefined:String(choice)} onChange={id=>{setChoice(Number(id));setReviewed(false);}} options={active.options.map((text,i)=>({ id: String(i), label: text }))} />
 <Button disabled={choice===null} onClick={()=>setReviewed(true)}>Explorar la consecuencia</Button>
 {reviewed && <div role="status"><h3>{choice===active.recommended?'Una decisión respaldada por el caso':'Esta decisión deja un riesgo sin resolver'}</h3><p>{active.feedback}</p><h4>Prepara tu entrega</h4><ul>{active.deliverables.map(x=><li key={x}>{x}</li>)}</ul><p><b>Variante:</b> {active.failure} Explica qué cambiarías y cómo verificarías el resultado.</p></div>}
 <details><summary>Rúbrica para revisar el proceso</summary><p>Guía para revisión humana; no asigna una nota automática.</p><div style={{overflowX:'auto'}}><table className="review-table"><thead><tr><th scope="col">Criterio</th><th scope="col">Por reforzar</th><th scope="col">En desarrollo</th><th scope="col">Evidencia sólida</th></tr></thead><tbody>{CASE_RUBRIC.map(x=><tr key={x.key}><th scope="row">{x.label}</th><td>{x.missing}</td><td>{x.developing}</td><td>{x.ready}</td></tr>)}</tbody></table></div></details>
 <h3>Proceso y entregables de las posiciones actuales</h3><Select label="Posición" value={position} onChange={event=>setPosition(event as CareerPositionKey)} options={[...Object.entries(ROLE_WORKFLOWS).map(([key,x]) => ({ id: String(key), label: String(x.title) }))]} /><p>{guide.process}</p><ul>{guide.activities.map(x=><li key={x}>{x}</li>)}</ul><h4>{guide.deliverable}</h4><ol>{guide.checklist.map(x=><li key={x}>{x}</li>)}</ol><p><b>Decisión:</b> {guide.decision}</p><p><b>Aceptación:</b> {guide.acceptance}</p><a href={guide.source} target="_blank" rel="noopener noreferrer">Referencia primaria del proceso</a>
 </section></LocalizedContent>;
}

