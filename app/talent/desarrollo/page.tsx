import {serverTranslator} from "../../../lib/localization/server";
import LocalizedServer from "../../components/localization/server";
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import programs from '../../../lib/position-curricula/published.json';
import { supportSession } from '../../../lib/support-session';
import { TalentError } from '../../../lib/talent/core';
import { developmentDashboard, developmentLearning, internalMobility } from '../../../lib/talent/development/server';
import { DEVELOPMENT_POLICY, PHASES, dueOn, positionAt, canonicalMilestones } from '../../../lib/talent/development/model';
import styles from './posthire.module.css';
import { Button, Checkbox, DatePicker, Select, TextArea, TextField } from "../../ui";

export const dynamic = 'force-dynamic';
export const metadata = { title:'Desarrollo profesional · Garciloga Talent', robots:{index:false,follow:false} };
const reviewLabels = { on_track:'En progreso', needs_support:'Necesita apoyo', adapted:'Adaptación revisada' };
function Command({org,id,version,action,children}:{org:string;id:string;version:number;action:string;children:ReactNode}) {
  return <LocalizedServer><form action="/api/talent/development" method="post" className={styles.form}>
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="bridge_id" value={id}/>
    <input type="hidden" name="version" value={version}/><input type="hidden" name="action" value={action}/>{children}
  </form></LocalizedServer>;
}
async function PositionSelect({available,name='position_key'}:{available:string[];name?:string}) {
  const t=await serverTranslator();
  return <LocalizedServer><Select label="Puesto" name={name} mark="required" options={[...programs.filter(p=>available.includes(p.key)).map((p) => ({ id: String(p.key), label: t(String(p.title)) }))]} /></LocalizedServer>;
}

export default async function DevelopmentPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const t=await serverTranslator();
  const params = await searchParams;
  const org = typeof params.organization_id === 'string' ? params.organization_id : '';
  if (await supportSession()) notFound();
  let d;
  try { d = await developmentDashboard(org); }
  catch (e) { if (e instanceof TalentError) notFound(); throw e; }
  const bridge = d.bridges.find(b=>b.id===params.bridge_id) ?? d.bridges[0];
  const learning = bridge ? await developmentLearning(org,bridge.id) : null;
  const {data:profiles,error:profileError} = await d.ctx.supabase.from('learning_job_profiles').select('position_key').order('position_key');
  const available = profileError ? [] : [...new Set((profiles??[]).map(p=>p.position_key as string))];
  let mobility;
  if (d.ctx.owner && typeof params.vacancy_id==='string' && typeof params.target==='string') {
    try { mobility = await internalMobility(org,params.vacancy_id,params.target); }
    catch (e) { if (!(e instanceof TalentError)) throw e; }
  }
  const title = (key:string) => programs.find(p=>p.key===key)?.title ?? key;
  return <LocalizedServer><main className={styles.main}>
    <header><p>Garciloga Talent · Desarrollo profesional</p><header className="gx-heading"><h1>Tu siguiente etapa</h1></header>
      <p>Incorporación, aprendizaje y oportunidades internas con objetivos acordados.</p>
      {params.saved==='1'&&<p role="status">Cambio guardado.</p>}
      <nav aria-label="Desarrollo"><a href="#bridge">Talent Bridge Academy</a><a href="#evolution">Career Evolution Engine</a>
        <a href="#mobility">Internal Mobility Hub</a><a href="#outcomes">Talent Outcomes Lab</a></nav>
    </header>
    <section id="bridge"><h2>Talent Bridge Academy</h2>
      <p>La empresa prepara una invitación. La persona autoriza su incorporación y decide si comparte un resumen de habilidades y participa en movilidad. Las evaluaciones de selección permanecen en su expediente original.</p>
      {d.ctx.owner&&<details><summary>Ofrecer incorporación a una persona contratada</summary>
        <p>Requiere una colocación activa y una cuenta verificada con membresía en esta empresa. La membresía se gestiona con las herramientas existentes de la empresa.</p>
        <Command org={org} id={crypto.randomUUID()} version={0} action="invite">
          <TextField label="Identificador de colocación" name="placement_id" defaultValue={typeof params.placement_id==='string'?params.placement_id:''} isRequired />
          <PositionSelect available={available}/><Button variant="secondary" type="submit" disabled={!available.length}>Preparar invitación</Button>
        </Command></details>}
      {!d.bridges.length?<p>No hay incorporaciones autorizadas para mostrar.</p>:<form method="get" className={styles.form}>
        <input type="hidden" name="organization_id" value={org}/><Select label="Proceso de incorporación" name="bridge_id" defaultValue={bridge?.id} options={[...d.bridges.map((b) => ({ id: String(b.id), label: String(`${title(b.position_key)} · ${b.user_id.slice(0,8)} · ${b.state}`) }))]} /><Button variant="secondary" type="submit">Ver proceso</Button></form>}
      {bridge&&<><h3>{title(bridge.position_key)}</h3><p>Inicio: {bridge.start_date} · Estado: {bridge.state}</p>
        {bridge.user_id===d.ctx.userId&&<Command org={org} id={bridge.id} version={bridge.version} action="consent">
          <input type="hidden" name="policy_version" value={DEVELOPMENT_POLICY}/>
          <fieldset><legend>Tus permisos en esta empresa</legend>
            <Checkbox defaultSelected={bridge.state==='active'} name="enroll">Autorizo participar en el proceso de incorporación y desarrollo de esta empresa.</Checkbox>
            <Checkbox defaultSelected={bridge.skills_shared} name="skills_shared">Autorizo al responsable con acceso profesional a consultar mi resumen de competencias de esta empresa.</Checkbox>
            <Checkbox defaultSelected={bridge.mobility_shared} name="mobility_shared">Autorizo usar ese resumen para identificar oportunidades internas.</Checkbox>
          </fieldset><p>Puedes retirar permisos aquí. La movilidad requiere compartir competencias. No se copian respuestas, notas privadas ni historial personal de otras empresas.</p>
          <Button variant="secondary" type="submit">Guardar mis permisos</Button>
        </Command>}
        {bridge.state==='active'&&<><p><Link href={`/teams/${org}/academy`}>Abrir Academia de la empresa</Link> · <Link href={`/teams/${org}/my-onboarding`}>Mi onboarding</Link></p>
          <p><Link href={bridge.user_id===d.ctx.userId?'/dashboard?view=learning':`/teams/${org}/person/${bridge.user_id}`}>Acordar objetivos, actividades y evidencias en el plan de desarrollo</Link></p>
          <div className={styles.phases}>{PHASES.map(phase=>{
            const phaseReviews=d.reviews.filter(r=>r.bridge_id===bridge.id&&r.phase===phase);
            const review=phaseReviews.find(r=>r.source==='observed')??phaseReviews[0];
            const canObserve=d.ctx.owner&&bridge.user_id!==d.ctx.userId&&!phaseReviews.some(r=>r.source==='observed');
            const due=dueOn(bridge.start_date,phase);
            const prior=phase===30||d.reviews.some(r=>r.bridge_id===bridge.id&&r.phase===phase-30);
            return <article key={phase}><h3>{phase} días</h3><p>Revisión: {due}</p>
              <ul>{canonicalMilestones.filter(m=>m.phase===phase).map(m=><li key={m.key}>{m.title}</li>)}</ul>
              {review&&!canObserve?<><p>{reviewLabels[review.adaptation]} · {review.source==='observed'?'Observación del responsable':'Autodeclaración'}</p>
                <p translate="no">{review.summary}</p><p>Retención: {review.retained?'Continúa':'No continúa'} · Próxima revisión: {review.next_review_on}</p></>
              :!prior?<p>Primero registra la revisión anterior.</p>:due>d.today?<p>Programada. La fecha no acredita progreso.</p>
              :<Command org={org} id={bridge.id} version={bridge.version} action="review">
                <input type="hidden" name="phase" value={phase}/><Select label="Adaptación" name="adaptation" options={[...Object.entries(reviewLabels).map(([key,label]) => ({ id: String(key), label: t(String(label)) }))]} />
                <Checkbox name="retained">La persona continúa en la empresa</Checkbox>
                <TextArea label="Progreso y siguiente actividad acordada" name="summary" maxLength={1000} isRequired />
                <DatePicker label="Próxima revisión" name="next_review_on" mark="required" />
                <p>Visible para la persona y el responsable autorizado. Evita información sensible.</p><Button variant="secondary" type="submit">Registrar revisión</Button>
              </Command>}
            </article>;
          })}</div></>}
      </>}
    </section>
    <section id="evolution"><h2>Career Evolution Engine</h2>
      {learning?<><p>Perfil de competencias, versión {learning.profileVersion}. Completar un curso no equivale a demostrar una habilidad.</p>
        <div className={styles.scroll}><table><thead><tr><th>Competencia</th><th>Nivel</th><th>Esperado</th><th>Evidencias</th></tr></thead><tbody>
          {learning.view.competencies.map(c=><tr key={c.key}><td>{c.name}</td><td>{c.level} · {c.status.label}</td><td>{c.expected}</td><td>{c.count}</td></tr>)}
        </tbody></table></div>
        <h3>Propuesta de ruta de aprendizaje</h3><p>Orientación para acordar un plan; cada entrega mantiene sus revisiones y evidencias originales.</p>
        {learning.view.proposals.map(p=><article key={p.key}><h4>{p.key} · {p.baseline} → {p.target}</h4><ul>{p.activities.map(a=><li key={a.key}>
          <Link href={`/role-training?organization_id=${org}&route=${a.route==='common'?'customer_success':a.route}&activity=${a.key}`}>{a.title}</Link>
        </li>)}</ul><p>{p.evidenceRequired}</p></article>)}
        {learning.self&&<p><Link href={`/pasaporte?organization_id=${org}`}>Pasaporte Profesional y evidencias</Link> · <Link href={`/decisions?organization_id=${org}`}>Árbol de decisiones</Link></p>}
      </>:<p>El resumen requiere incorporación activa, permisos de la persona y acceso autorizado a Formación por puesto.</p>}
      {bridge&&<details><summary>Historial profesional y temporal</summary><p>Puesto al {d.today}: {title(positionAt(d.events,bridge.id,d.today)??'Pendiente de inicio')}</p>
        <ol>{d.events.filter(e=>e.bridge_id===bridge.id).map(e=><li key={e.id}>{e.effective_on} · {e.kind} · {title(e.position_key)} · registro {e.recorded_at}</li>)}</ol>
      </details>}
    </section>
    <section id="mobility"><h2>Internal Mobility Hub</h2><p>Las oportunidades usan competencias profesionales compartidas de forma voluntaria. Las decisiones de cambio y promoción requieren revisión humana.</p>
      {d.ctx.owner?<><form method="get" className={styles.form}><input type="hidden" name="organization_id" value={org}/>
        <TextField label="Vacante interna abierta" name="vacancy_id" isRequired />
        <PositionSelect available={available} name="target"/><Button variant="secondary" type="submit">Identificar habilidades relevantes</Button></form>
        {mobility?<><h3 translate="no">{mobility.vacancy.title}</h3><p>Perfil elegido por el responsable: {title(mobility.positionKey)}. Verifica que sus requisitos correspondan a la vacante.</p>
          {!mobility.matches.length&&<p className="gds-empty-inline">No hay resúmenes compartidos con permisos suficientes.</p>}
          {mobility.matches.map(m=><article key={m.bridgeId}><p>Colaborador {m.userId.slice(0,8)}: {m.matched} de {m.required} competencias demostradas con el nivel esperado. Brechas: {m.gaps.length}.</p>
            <Link href={`/talent/desarrollo?organization_id=${org}&bridge_id=${m.bridgeId}`}>Revisar desarrollo antes de decidir</Link></article>)}
        </>:params.vacancy_id&&<p role="status">No se pudo consultar la vacante con los permisos actuales.</p>}
        {bridge?.state==='active'&&<details><summary>Registrar cambio de puesto o promoción acordada</summary>
          <Command org={org} id={bridge.id} version={bridge.version} action="position_changed"><PositionSelect available={available}/>
            <TextField label="Vacante abierta de destino" name="vacancy_id" isRequired /><Button variant="secondary" type="submit">Confirmar cambio de puesto</Button></Command>
          <Command org={org} id={bridge.id} version={bridge.version} action="promoted"><PositionSelect available={available}/>
            <TextField label="Vacante del programa de promoción" name="vacancy_id" isRequired /><Button variant="secondary" type="submit">Confirmar promoción</Button></Command>
        </details>}
      </>:<p>Puedes autorizar la participación en tus permisos de incorporación y conversar sobre oportunidades en tu revisión de desarrollo.</p>}
    </section>
    <section id="outcomes"><h2>Talent Outcomes Lab</h2><p>Resultados del conjunto que tienes permiso de consultar. Retención observada = incorporaciones que continúan / revisiones observadas. La unidad de seguimiento es cada colocación contratada. Los faltantes y las autodeclaraciones se muestran por separado.</p>
      <div className={styles.scroll}><table><thead><tr><th>Día</th><th>Elegibles</th><th>Observadas</th><th>Autodeclaradas</th><th>Sin revisión</th><th>Retención observada</th><th>Necesitan apoyo</th></tr></thead><tbody>
        {d.indicators.map(i=><tr key={i.phase}><td>{i.phase}</td><td>{i.eligible}</td><td>{i.observed}</td><td>{i.selfReported}</td><td>{i.missing}</td><td>{i.retentionRate===null?'Sin datos':Math.round(i.retentionRate*100)+'%'}</td><td>{i.needsSupport}</td></tr>)}
      </tbody></table></div><p><a href={`/api/talent/development?organization_id=${org}`}>Exportar mi vista autorizada (JSON)</a></p>
    </section>
  </main></LocalizedServer>;
}
