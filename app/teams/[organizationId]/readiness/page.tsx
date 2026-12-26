import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {toolLabsEnabled} from '../../../../lib/tool-labs';
import {LAB_ENTRIES,teamProgress,type ProgressRow} from '../../../../lib/activity-attempts';
import {trainingCoverage,TRAINING_COVERAGE_COPY} from '../../../../lib/enterprise-readiness';
import {ROLE_WORKFLOWS} from '../../../../lib/career-role-workflows';
import {serverTranslator} from '../../../../lib/localization/server';
import {Button} from '../../../ui';
import styles from '../development-reports.module.css';

const SKILLS=LAB_ENTRIES.filter(entry=>entry.level==='skill');
type VisibleProgress=ProgressRow&{user_id:string;display_name:string|null};

/** Vista de solo lectura. El RPC valida actor/organización y limita personas visibles;
 * el servicio jamás consulta perfiles fuera de ese conjunto validado.
 */
export default async function TeamReadiness({params}:{params:Promise<{organizationId:string}>}){
 if(!toolLabsEnabled())notFound();
 const {organizationId:org}=await params;
 if(!isUuid(org))notFound();
 const session=await workspaceUser();
 if(!session)redirect('/login');
 const admin=createAdminSupabase();
 const [{data,error},t]=await Promise.all([
  admin.rpc('organization_activity_progress',{p_org:org,p_actor:session.user.id}),
  serverTranslator(),
 ]);
 if(error)notFound();
 const progress=((data??[]) as VisibleProgress[]).filter(row=>row.activity_key.startsWith('skill-'));
 const people=teamProgress(progress,SKILLS);
 const ids=people.map(person=>person.user_id);
 const membership=ids.length
  ?await admin.from('organization_memberships').select('user_id,learning_position_key').eq('organization_id',org).eq('active',true).in('user_id',ids)
  :{data:[],error:null};
 if(membership.error)notFound();
 const positions=new Map((membership.data??[]).map(item=>[item.user_id,item.learning_position_key as string|null]));
 const view=people.map(person=>{
  const position=positions.get(person.user_id)??null;
  const completed=progress.filter(row=>row.user_id===person.user_id&&row.mastered).map(row=>row.activity_key);
  return {...person,position,coverage:trainingCoverage(position,completed)};
 });
 return <LocalizedContent><main className={`wrap team-development-page ${styles.reportPage}`}><header className="gx-heading"><p className="gx-eyebrow">Aprendizaje · Equipos</p><h1>Preparación formativa por puesto</h1></header>
  <p>Solo práctica de esta compañía. Cobertura de habilidades prioritarias, no evaluación de desempeño, aptitud laboral, promoción ni certificación.</p>
  <section className={`card ${styles.card}`}><h2>Cobertura de formación</h2>
   <p>Personas con práctica visible: {view.length}. Solo aparecen personas e intentos consultables por tu rol.</p>
   {view.length?<div className={`vivo-table-scroll ${styles.tableScroll}`} tabIndex={0} role="region" aria-label="Cobertura de práctica por persona">
    <table><caption>Habilidades prioritarias practicadas por puesto</caption>
     <thead><tr><th scope="col">Persona</th><th scope="col">Puesto de aprendizaje</th><th scope="col">Cobertura</th><th scope="col">Siguiente acción</th></tr></thead>
     <tbody>{view.map(person=><tr key={person.user_id}>
      <th scope="row" translate="no">{person.name||'Sin nombre visible'}</th>
      <td>{person.position&&Object.hasOwn(ROLE_WORKFLOWS,person.position)?t(ROLE_WORKFLOWS[person.position as keyof typeof ROLE_WORKFLOWS].title):'Sin puesto configurado'}</td>
      <td>{person.coverage.total?person.coverage.covered+' / '+person.coverage.total+' ('+person.coverage.coveragePercent+' %)':'—'}</td>
      <td>{TRAINING_COVERAGE_COPY[person.coverage.status]}
       {person.coverage.missingSkills.length>0&&<details><summary>Ver habilidades pendientes ({person.coverage.missingSkills.length})</summary>
        <ul>{person.coverage.missingSkills.map(skill=><li key={skill.key}>{skill.title}</li>)}</ul></details>}
      </td>
     </tr>)}</tbody>
    </table></div>
   :<p className={styles.empty}>No hay prácticas por puesto visibles desde esta compañía. Esto no implica que no exista formación.</p>}
   <p>La cobertura completa solo abre una revisión humana; no cambia puesto, sueldo, permisos ni acceso.</p>
  </section>
  <nav className={styles.actions} aria-label="Acciones de formación"><Button variant="secondary" href={'/teams/'+org+'/skills'}>Volver a habilidades</Button><Button href={'/role-skills?organization_id='+org}>Abrir prácticas</Button></nav>
 </main></LocalizedContent>;
}
