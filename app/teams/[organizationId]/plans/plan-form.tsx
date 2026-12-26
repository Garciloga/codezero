import LocalizedServer from "../../../components/localization/server";
import { Button, buttonClass, Checkbox, DatePicker, Select, TextArea, TextField } from '../../../ui';
import styles from './plans.module.css';

type Option={user_id:string;name:string};
type Activity={id:number;title:string;kind:string};
type Initial={id?:string;name:string;objective:string;owner_id:string;due_date:string;activities:number[];targets:string[]};
const KIND:Record<string,string>={exercise:'Ejercicio',deliverable:'Entregable',project:'Proyecto',capstone:'Proyecto final'};

/** B3.2 · Formulario de plan: datos, actividades del catálogo existente y personas visibles. */
export default function PlanForm({org,people,owners,catalog,initial}:{org:string;people:Option[];owners:Option[];catalog:Activity[];initial:Initial}){
 return <LocalizedServer><form className={`${styles.panel} ${styles.form}`} method="post" action="/api/teams/training-plans">
  <h2>{initial.id?'Editar plan (borrador)':'Nuevo plan de formación'}</h2>
  <input type="hidden" name="action" value="save"/><input type="hidden" name="organization_id" value={org}/>{initial.id&&<input type="hidden" name="plan_id" value={initial.id}/>}
  <TextField label="Nombre" name="name" maxLength={120} minLength={3} defaultValue={initial.name} isRequired />
  <TextArea label="Objetivo" name="objective" maxLength={1500} minLength={10} defaultValue={initial.objective} isRequired rows={3} />
  <Select label="Responsable" name="owner_id" defaultValue={initial.owner_id} mark="required" options={[...owners.map((o) => ({ id: String(o.user_id), label: String(o.name) }))]} />
  <DatePicker label="Fecha límite" name="due_date" defaultValue={initial.due_date} mark="required" />
  <fieldset><legend>Actividades (en orden de lista)</legend>
   <div className={styles.checkList}>{catalog.map(a=><Checkbox key={a.id} className={styles.checkOption} name="activity" value={String(a.id)} defaultSelected={initial.activities.includes(a.id)}><span>{a.title} · {KIND[a.kind]??a.kind}</span></Checkbox>)}</div>
  </fieldset>
  <fieldset><legend>Personas</legend>
   {people.length?<div className={styles.checkList}>{people.map(p=><Checkbox key={p.user_id} className={styles.checkOption} name="target" value={String(p.user_id)} defaultSelected={initial.targets.includes(p.user_id)}><span translate="no">{p.name}</span></Checkbox>)}</div>:<p>No hay personas que puedas gestionar en esta organización.</p>}
  </fieldset>
  <p className="muted">Guardar no asigna nada todavía. Al activar el plan, cada persona recibe las actividades con la fecha límite.</p>
  <Button type="submit">Guardar borrador</Button>
 </form></LocalizedServer>;
}
