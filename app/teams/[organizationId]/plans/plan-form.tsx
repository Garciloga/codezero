import {buttonClass} from '../../../ui';
import styles from './plans.module.css';

type Option={user_id:string;name:string};
type Activity={id:number;title:string;kind:string};
type Initial={id?:string;name:string;objective:string;owner_id:string;due_date:string;activities:number[];targets:string[]};
const KIND:Record<string,string>={exercise:'Ejercicio',deliverable:'Entregable',project:'Proyecto',capstone:'Proyecto final'};

/** B3.2 · Formulario de plan: datos, actividades del catálogo existente y personas visibles. */
export default function PlanForm({org,people,owners,catalog,initial}:{org:string;people:Option[];owners:Option[];catalog:Activity[];initial:Initial}){
 return <form className={`${styles.panel} ${styles.form}`} method="post" action="/api/teams/training-plans">
  <h2>{initial.id?'Editar plan (borrador)':'Nuevo plan de formación'}</h2>
  <input type="hidden" name="action" value="save"/><input type="hidden" name="organization_id" value={org}/>{initial.id&&<input type="hidden" name="plan_id" value={initial.id}/>}
  <label>Nombre<input name="name" required minLength={3} maxLength={120} defaultValue={initial.name}/></label>
  <label>Objetivo<textarea name="objective" rows={3} required minLength={10} maxLength={1500} defaultValue={initial.objective}/></label>
  <label>Responsable<select name="owner_id" required defaultValue={initial.owner_id}>{owners.map(o=><option key={o.user_id} value={o.user_id}>{o.name}</option>)}</select></label>
  <label>Fecha límite<input type="date" name="due_date" required defaultValue={initial.due_date}/></label>
  <fieldset><legend>Actividades (en orden de lista)</legend>
   <div className={styles.checkList}>{catalog.map(a=><label key={a.id} className={styles.checkOption}><input type="checkbox" name="activity" value={a.id} defaultChecked={initial.activities.includes(a.id)}/><span>{a.title} · {KIND[a.kind]??a.kind}</span></label>)}</div>
  </fieldset>
  <fieldset><legend>Personas</legend>
   {people.length?<div className={styles.checkList}>{people.map(p=><label key={p.user_id} className={styles.checkOption}><input type="checkbox" name="target" value={p.user_id} defaultChecked={initial.targets.includes(p.user_id)}/><span>{p.name}</span></label>)}</div>:<p>No hay personas que puedas gestionar en esta organización.</p>}
  </fieldset>
  <p className="muted">Guardar no asigna nada todavía. Al activar el plan, cada persona recibe las actividades con la fecha límite.</p>
  <button className={buttonClass({})}>Guardar borrador</button>
 </form>;
}
