import LocalizedServer from "../localization/server";
import Link from 'next/link';
import type {TeamMemberProfileData} from '../../../lib/detroid/team-member-profile';
import {Badge,Bars,Cards,Legend,List,Notice,Panel,Root,TrendChart,Two,styles} from './blocks';
import TeamDecisionMap from '../prisma-team-decision-map/team-decision-map';
import type {TeamDecisionMapSnapshot} from '../../../lib/detroid/team-decision-map';

const GOAL:Record<string,string>={met:'Alcanzado',in_progress:'En progreso',no_evidence:'Sin evidencia'};
function DecisionActivityHeatmap({snapshot}:{snapshot:TeamDecisionMapSnapshot}){
 const rows=[
  {title:'Decisiones tomadas',values:snapshot.months.map(m=>snapshot.realNodes.filter(n=>n.month===m).length)},
  {title:'Consecuencias conectadas',values:snapshot.months.map(m=>snapshot.realNodes.filter(n=>n.month===m&&n.observedCauseSequences.length>0).length)},
  {title:'Alternativas inmediatas',values:snapshot.months.map(m=>snapshot.silhouettes.filter(n=>n.month===m).length)}
 ];
 const max=Math.max(1,...rows.flatMap(r=>r.values));
 return <LocalizedServer><div>
  <h3>Mapa de calor de decisiones compartidas</h3>
  <p>Actividad de cada mes narrativo: elecciones realizadas, consecuencias anteriores observadas y alternativas disponibles en aquel momento. No es una puntuación ni revela escenas futuras.</p>
  <div className={styles.scroll}><table className={styles.heat}>
   <caption>Actividad del recorrido PRISMA autorizado por mes</caption>
   <thead><tr><th scope="col">Señal</th>{snapshot.months.map(m=><th scope="col" key={m}>{m}</th>)}</tr></thead>
   <tbody>{rows.map(row=><tr key={row.title}>
    <th scope="row">{row.title}</th>{row.values.map((count,index)=><td key={snapshot.months[index]}
     title={row.title+' · '+snapshot.months[index]+': '+count}
     style={{background:`color-mix(in srgb, var(--pa-validated) ${Math.round(count/max*70)}%, var(--orbit-paper))`}}>{count}</td>)}
   </tr>)}</tbody>
  </table></div>
 </div></LocalizedServer>;
}

type Share={id:string;updatedAt:string};
export default function TeamMemberProfile({
 data,organizationId,shared=[],sharedMap=null,sharingAvailable=false,role,positionKey
}:{
 data:TeamMemberProfileData;organizationId:string;
 shared?:Share[];sharedMap?:TeamDecisionMapSnapshot|null;
 sharingAvailable?:boolean;role:string;positionKey:string|null;
}){
 const href=(path:string)=>path+'?'+new URLSearchParams({empresa:organizationId,integrante:data.userId});
 return <LocalizedServer><Root>
  <Panel title="Expediente profesional 360 · Datos autorizados">
   <p>Información formativa y laboral vinculada a tu organización. El líder solo puede consultar a las personas de su ámbito de supervisión. Las decisiones personales de PRISMA requieren autorización expresa del integrante.</p>
   <Cards items={[
    {label:'Estado en la organización',value:role},
    {label:'Puesto / perfil',value:positionKey??'Sin posición asignada'},
    {label:'Competencias validadas',value:data.stateCounts.validated},
    {label:'Por revisar',value:data.stateCounts.pending_review}
   ]}/>
  </Panel>
  <Two>
   <Panel title="Mapa de calor individual · Evolución de competencias"
    note={"Nivel observado a lo largo de seis meses; 0 indica ausencia de evidencia. No equivale a calificación de rendimiento."}>
    <div className={styles.scroll}>
     <table className={styles.heat}>
      <caption>Niveles de evidencia por competencia y mes</caption>
      <thead><tr><th scope="col">Competencia</th>{data.months.map(m=><th key={m} scope="col">{m}</th>)}</tr></thead>
      <tbody>{data.heatmap.map(row=><tr key={row.key}>
       <th scope="row">{row.name}</th>{row.levels.map((level,i)=><td key={data.months[i]}
        title={row.name+' · '+data.months[i]+' · nivel '+level}
        style={{background:`color-mix(in srgb, var(--pa-validated) ${Math.min(80,level*20)}%, var(--orbit-paper))`}}>
        {level===0?'—':level}</td>)}
      </tr>)}</tbody>
     </table>
    </div>
    <p>Los niveles reflejan evidencia acumulada; las revisiones humanas y los estados formales aparecen por separado.</p>
   </Panel>
   <Panel title="Mapa de calor · Estado actual de las competencias"
    note={"Distingue explícitamente evidencia validada, observada, pendiente o ausente."}>
    <Legend/>
    <List>{data.map.map(c=><li key={c.key}>
     <span><strong>{c.name}</strong> <Badge state={c.state}/></span>
     <small>Nivel validado: {c.validatedLevel??'—'} · esperado: {c.expected??'—'} · {c.evidenceCount} evidencias</small>
    </li>)}</List>
   </Panel>
  </Two>
  <Two>
   <Panel title="Trayectoria mensual" note={"Evolución de competencias con evidencia y validación real."}>
    <TrendChart title="Competencias por mes" labels={data.monthly.map(m=>m.month.slice(2))}
     max={data.map.length} unit="competencias" series={[
      {name:'Validadas',values:data.monthly.map(m=>m.verified)},
      {name:'Con evidencia',values:data.monthly.map(m=>m.withEvidence)}
     ]}/>
   </Panel>
   <Panel title="Fortalezas y oportunidades" note={"Derivadas de evidencia académica; no son puntuaciones de empleabilidad."}>
    {data.strengths.length?<List>{data.strengths.map(s=><li key={s.key}><strong>{s.name}</strong><small>{s.why}</small></li>)}</List>:
     <Notice>Sin fortalezas revisadas suficientes para destacarlas.</Notice>}
    {data.opportunities.length?<List>{data.opportunities.slice(0,5).map(g=><li key={g.key}>
     <strong>{g.name} <Badge state={g.state}/></strong><small>{g.why}</small></li>)}</List>:
     <Notice>Sin brechas de evidencia identificadas.</Notice>}
   </Panel>
  </Two>
  <Two>
   <Panel title="Plan de crecimiento">
    {data.plan.length?data.plan.map(p=><div key={p.id}>
     <p>Fecha objetivo: {p.dueAt.slice(0,10)}{p.overdue?' · plazo cumplido':''}</p>
     <Bars items={p.goals.map(g=>({label:`${g.name} · ${GOAL[g.status]??g.status}`,value:g.current}))}
      max={4} unit="/4"/>
    </div>):<Notice>No hay un plan de desarrollo organizacional activo para esta persona.</Notice>}
   </Panel>
   <Panel title="Recomendaciones de formación">
    {data.recommendations.length?<List>{data.recommendations.map(r=><li key={r.competency}>
     <strong>{r.activity?.title??'Solicitar revisión de evidencia'}</strong>
     <small>{r.name} · {r.rationale}</small></li>)}</List>:<Notice>Sin recomendaciones derivadas de evidencia por ahora.</Notice>}
    <details><summary>Argumentación en casos revisados</summary>
     {data.argumentation.items.length?<List>{data.argumentation.items.map(a=><li key={a.id}>
      <strong>{a.activity} · {a.reviewedAt.slice(0,10)}</strong>
      <small>{Object.entries(a.scores).map(([key,val])=>key+': '+val+'/4').join(' · ')}</small>
      {a.feedback&&<small><span translate="no">{a.feedback}</span></small>}
     </li>)}</List>:<Notice>Aún no hay rúbricas humanas de PRISMA registradas en el ámbito de esta empresa.</Notice>}
    </details>
   </Panel>
  </Two>
  <Panel title="Árbol de decisiones · Recorridos personales autorizados"
   note={"El árbol visual solo muestra decisiones que esta persona permitió compartir expresamente con la organización; no revela escenas futuras, razones privadas ni otros intentos."}>
   {sharingAvailable?shared.length?<>
    <p>{shared.length} recorrido(s) compartido(s) voluntariamente. Puedes examinar las decisiones conectadas y sus consecuencias observadas.</p>
    {sharedMap&&<><DecisionActivityHeatmap snapshot={sharedMap}/><TeamDecisionMap snapshot={sharedMap}/></>}
    <List>{shared.map((s,i)=><li key={s.id}>
     <Link href={href('/analytics/prisma/equipo/decisiones')+'&intento='+encodeURIComponent(s.id)}>
      Recorrido compartido {i+1} · {s.updatedAt.slice(0,10)}
     </Link>
    </li>)}</List>
   </>:<Notice>La persona todavía no ha compartido un recorrido personal de PRISMA con esta organización.</Notice>:
    <Notice>La consulta de decisiones personales está deshabilitada hasta completar la verificación de permisos y consentimiento. El resto del expediente muestra únicamente datos de aprendizaje autorizados.</Notice>}
  </Panel>
  <p style={{fontSize:12,color:'var(--vivo-muted)'}}>
   Este expediente es de uso formativo y acompañamiento. No usar como clasificación automática, sanción, contratación o promoción.
   Las decisiones en escenarios ficticios no son un indicador directo del desempeño laboral.
  </p>
 </Root></LocalizedServer>;
}
