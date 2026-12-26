import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {impact,methodText,type Measure,type Study} from '../../../../lib/impact-study';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";
import {impactEvidenceChecks,type ImpactReportMeasure} from '../../../../lib/growth-suite/impact-report';
import { Button, Select, TextArea, TextField } from "../../../ui";
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={INVALID_STUDY:'Revisa el estudio: nombre y métrica (3+), unidad, dirección, etiquetas de periodo (3+) y montos no negativos.',INVALID_MEASURE:'Captura un promedio numérico, un tamaño de muestra entero (1 o más) y la fuente (5 a 500 caracteres).',INVALID_PLAN:'Ese plan de formación no es de esta empresa.',NOT_FOUND:'No encontramos el estudio.',FORBIDDEN:'Solo owner o admin gestionan los estudios de impacto.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};
const COHORT={trained:'Grupo formado',comparison:'Grupo de comparación (opcional)'} as const;

/** B3.8 · Impacto y retorno con línea base: valores agregados, método explícito y límites visibles. */
export default async function Impact({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams,admin=createAdminSupabase();
 const own=await admin.from('organization_memberships').select('role,member_kind,active').eq('organization_id',org).eq('user_id',session.user.id).maybeSingle();
 if(own.error||!own.data?.active||!['owner','admin'].includes(own.data.role)||own.data.member_kind!=='employee')redirect(`/teams/${org}`);
 const [studies,plans]=await Promise.all([
  admin.from('impact_studies').select('*').eq('organization_id',org).is('archived_at',null).order('created_at',{ascending:false}),
  admin.from('training_plans').select('id,name').eq('organization_id',org).order('name'),
 ]);
 if(studies.error||plans.error)throw Error('IMPACT_UNAVAILABLE');
 const current=(studies.data??[]).find(s=>s.id===q.s)??null;
 const measures=current?((await admin.from('impact_measurements').select('cohort,period,mean,sample_size,source,recorded_at').eq('study_id',current.id)).data??[]):[];
 const study:Study|null=current?{metric:current.metric,unit:current.unit,better:current.better,training_cost:current.training_cost===null?null:Number(current.training_cost),value_per_unit:current.value_per_unit===null?null:Number(current.value_per_unit),currency:current.currency}:null;
 const result=study?impact(study,measures.map(m=>({...m,mean:Number(m.mean)})) as Measure[]):null;
 const quality=study?impactEvidenceChecks(measures.map(m=>({...m,mean:Number(m.mean)})) as ImpactReportMeasure[]):[];
 const v=current??{name:'',metric:'',unit:'',better:'lower',training_plan_id:'',baseline_label:'',after_label:'',training_cost:'',value_per_unit:'',currency:'MXN',method_notes:''};
 const hidden=(n:string,val:string)=><input type="hidden" name={n} value={val}/>;
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-impact"><header className="gx-heading"><p className="gx-eyebrow">Impacto</p><h1>Impacto y retorno de la formación</h1>
  <p>Compara una métrica de negocio antes y después de la formación, con un grupo de comparación si lo tienes. Solo se capturan promedios y tamaños de muestra con su fuente, nunca datos por persona. El resultado muestra su método y sus límites para que cualquiera pueda recalcularlo.</p></header>
  <nav className="team-governance-nav" aria-label="Secciones de impacto"><a href="#estudios">Estudios</a>{current&&<a href="#trazabilidad">Trazabilidad</a>}{current&&result&&<a href="#resultados">Resultados</a>}<a href="#formulario-estudio">{current?'Editar estudio':'Nuevo estudio'}</a></nav>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">Cambio guardado.</p>}
  <div className="gds-split"><div className="gds-split-main">
  <section id="estudios" className="card"><h2>Estudios</h2>{(studies.data??[]).length?<ul>{(studies.data??[]).map(s=><li key={s.id}><Link prefetch={false} href={`/teams/${org}/impact?s=${s.id}`} aria-current={current?.id===s.id?'page':undefined}>{s.name}</Link> · {s.metric} ({s.unit})</li>)}</ul>:<p className="gds-empty-inline">Aún no hay estudios.</p>}
   {current&&<p><Link prefetch={false} href={`/teams/${org}/impact`}>Nuevo estudio</Link></p>}</section>
  {current&&study&&<section id="trazabilidad" className="card">
   <h2>Integridad y trazabilidad del estudio</h2>
   <p>Esta comprobación identifica datos disponibles y pendientes; no es un porcentaje de certeza ni una evaluación de personas.</p>
   <ul>{quality.map(x=><li key={x.key}><strong>{x.ok?'Verificado':'Pendiente'}:</strong> {x.text}</li>)}</ul>
   <p><Link className="btn secondary" prefetch={false} href={'/api/teams/impact/report?organization_id='+org+'&study_id='+current.id}>Exportar reporte agregado y método (CSV)</Link></p>
   <p className="muted">El CSV incluye promedios, tamaños de muestra, fuentes, advertencias y fórmulas explicables. Accesible únicamente a responsables owner/admin, sin nombres ni datos de empleados.</p>
  </section>}
  {current&&study&&result&&<section id="resultados" className="card"><h2>{current.name}</h2>
   {result.ready?<><p><strong>Mejora:</strong> {result.improvement} {study.unit}{result.percent!==null?` (${result.percent}% frente a la línea base)`:''} · método: {result.method==='difference_in_differences'?'diferencia en diferencias':'antes y después'}</p>
    {result.benefit!==null&&<p><strong>Beneficio estimado:</strong> {result.benefit.toLocaleString('es-MX')} {study.currency}{result.roi!==null?` · retorno ${result.roi}%`:''}</p>}</>:null}
   <p className="muted">{methodText(study,result)}</p>
   <ul>{result.caveats.map(c=><li key={c}>{c}</li>)}</ul>
   {current.training_plan_id&&<p><Link prefetch={false} href={`/teams/${org}/plans/${current.training_plan_id}`}>Ver avance del plan de formación</Link></p>}
   <h3>Valores agregados</h3>{(['trained','comparison'] as const).map(cohort=><fieldset key={cohort}><legend>{COHORT[cohort]}</legend>{(['baseline','after'] as const).map(period=>{const m=measures.find(x=>x.cohort===cohort&&x.period===period);return <form key={period} method="post" action="/api/teams/impact" style={{marginBottom:12}}>
    {hidden('organization_id',org)}{hidden('study_id',current.id)}{hidden('cohort',cohort)}{hidden('period',period)}
    <p><strong>{period==='baseline'?current.baseline_label:current.after_label}</strong>{m?` · registrado ${m.recorded_at.slice(0,10)}`:''}</p>
    <label>Promedio ({current.unit})<input name="mean" inputMode="decimal" required defaultValue={m?String(m.mean):''}/></label>
    <TextField label="Casos medidos" name="sample_size" defaultValue={m?.sample_size??''} isRequired inputMode="numeric" />
    <TextField label="Fuente (sistema, reporte o periodo)" name="source" maxLength={500} minLength={5} defaultValue={m?.source??''} isRequired />
    <Button variant="secondary" type="submit" name="action" value="measure">Guardar valor</Button>{m&&<> <Button variant="secondary" type="submit" name="action" value="remove">Quitar</Button></>}</form>;})}</fieldset>)}
  </section>}
  </div><aside className="gds-split-side">
  <form id="formulario-estudio" className="card" method="post" action="/api/teams/impact"><h2>{current?'Editar estudio':'Nuevo estudio'}</h2>{hidden('organization_id',org)}{hidden('action','save')}{current&&hidden('study_id',current.id)}
   <TextField label="Nombre" name="name" maxLength={120} minLength={3} defaultValue={v.name} isRequired />
   <TextField label="Métrica de negocio" name="metric" maxLength={120} minLength={3} placeholder="Tiempo medio de resolución de tickets" defaultValue={v.metric} isRequired />
   <TextField label="Unidad" name="unit" maxLength={30} placeholder="horas" defaultValue={v.unit} isRequired />
   <Select label="¿Qué es mejor?" name="better" defaultValue={v.better} options={[{ id: "lower", label: "Que baje" }, { id: "higher", label: "Que suba" }]} />
   <Select label="Plan de formación evaluado (opcional)" name="training_plan_id" defaultValue={v.training_plan_id??''} options={[{ id: "", label: "Sin plan" }, ...(plans.data??[]).map((p) => ({ id: String(p.id), label: String(p.name) }))]} />
   <TextField label="Periodo base" name="baseline_label" maxLength={80} minLength={3} placeholder="Ago–sep 2026" defaultValue={v.baseline_label} isRequired />
   <TextField label="Periodo posterior" name="after_label" maxLength={80} minLength={3} placeholder="Nov–dic 2026" defaultValue={v.after_label} isRequired />
   <TextField label="Costo total de la formación (opcional)" name="training_cost" inputMode="decimal" defaultValue={v.training_cost===null?'':String(v.training_cost)} />
   <TextField label="Valor de una unidad de mejora por caso (opcional)" name="value_per_unit" inputMode="decimal" defaultValue={v.value_per_unit===null?'':String(v.value_per_unit)} />
   <TextField label="Moneda" name="currency" maxLength={3} defaultValue={v.currency} />
   <TextArea label="Notas de método (cómo se eligieron grupos y periodos)" name="method_notes" maxLength={3000} defaultValue={v.method_notes??''} rows={3} />
   <Button type="submit">Guardar estudio</Button></form>
  </aside></div>
  <div className="gds-app-actions"><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></div>
 </main></LocalizedContent>;
}
