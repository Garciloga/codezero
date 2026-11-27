import {moduleToForm,type CourseContent} from '../../../../lib/course-editorial';
import {buttonClass} from '../../../ui';
import styles from './playbooks.module.css';

/** Formulario de playbook: un bloque por módulo; cada paso abre con «## Nombre del paso | minutos». */
export default function PlaybookForm({org,playbookId,content}:{org:string;playbookId?:string;content:CourseContent}){
 const modules=[...content.modules,{title:'',lessons:[]}];
 return <form className={`card playbook-form ${styles.form}`} method="post" action="/api/teams/playbooks">
  <input type="hidden" name="action" value="save"/><input type="hidden" name="organization_id" value={org}/>{playbookId&&<input type="hidden" name="playbook_id" value={playbookId}/>}
  <label>Nombre del proceso<input name="title" required minLength={3} maxLength={120} defaultValue={content.title}/></label>
  <label>Para qué sirve<textarea name="summary" rows={3} required minLength={20} maxLength={1200} defaultValue={content.summary}/></label>
  <label>Para quién es<input name="audience" required minLength={3} maxLength={300} defaultValue={content.audience}/></label>
  <p className="muted">Escribe cada paso empezando una línea con «## Nombre del paso | minutos» y debajo sus instrucciones. Deja vacío el último módulo si no lo necesitas.</p>
  {modules.map((m,i)=><fieldset key={i} className="playbook-form-module"><legend>Módulo {i+1}</legend>
   <label>Título del módulo<input name="module_title" maxLength={160} defaultValue={m.title}/></label>
   <label>Pasos<textarea name="module_body" rows={8} defaultValue={moduleToForm(m)} placeholder={'## Revisar la solicitud | 5\nComprueba que la solicitud tenga número de cliente y prioridad.'}/></label>
  </fieldset>)}
  <button className={buttonClass({})}>Guardar borrador</button>
 </form>;
}
