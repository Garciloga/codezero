import LocalizedServer from "../../../components/localization/server";
import {buttonClass} from '../../../ui';
import styles from './playbooks.module.css';
import {moduleToForm,type CourseContent} from '../../../../lib/course-editorial';
import { Button, TextArea, TextField } from "../../../ui";

/** Formulario de playbook: un bloque por módulo; cada paso abre con «## Nombre del paso | minutos». */
export default function PlaybookForm({org,playbookId,content}:{org:string;playbookId?:string;content:CourseContent}){
 const modules=[...content.modules,{title:'',lessons:[]}];
 return <LocalizedServer><form className={`card playbook-form ${styles.form}`} method="post" action="/api/teams/playbooks">
  <input type="hidden" name="action" value="save"/><input type="hidden" name="organization_id" value={org}/>{playbookId&&<input type="hidden" name="playbook_id" value={playbookId}/>}
  <TextField label="Nombre del proceso" name="title" maxLength={120} minLength={3} defaultValue={content.title} isRequired />
  <TextArea label="Para qué sirve" name="summary" maxLength={1200} minLength={20} defaultValue={content.summary} isRequired rows={3} />
  <TextField label="Para quién es" name="audience" maxLength={300} minLength={3} defaultValue={content.audience} isRequired />
  <p className="muted">Escribe cada paso empezando una línea con «## Nombre del paso | minutos» y debajo sus instrucciones. Deja vacío el último módulo si no lo necesitas.</p>
  {modules.map((m,i)=><fieldset key={i} className="playbook-form-module"><legend>Módulo {i+1}</legend>
   <TextField label="Título del módulo" name="module_title" maxLength={160} defaultValue={m.title} />
   <TextArea label="Pasos" name="module_body" placeholder={'## Revisar la solicitud | 5\nComprueba que la solicitud tenga número de cliente y prioridad.'} defaultValue={moduleToForm(m)} rows={8} />
  </fieldset>)}
  <Button type="submit">Guardar borrador</Button>
 </form></LocalizedServer>;
}
