import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../components/localization/server';
import {createAdminSupabase} from '../../../lib/admin';
import {accountNavigation} from '../../../lib/organization-server';
import {roleTrainingEnabled,trainingPerson} from '../../../lib/role-training-server';
import {competencyProfile,type CompetencyKey} from '../../../lib/competency-matrix';
import {suggestedUnits} from '../../../lib/role-training-content';
import {ROLE_WORKFLOWS} from '../../../lib/career-role-workflows';
import {mobilityFit,positionCounts} from '../../../lib/expansion/internal-mobility.mjs';
import {workspaceUser} from '../../../lib/workspace-server';
import {growthAdvancedEnabled} from '../../../lib/growth-suite/advanced-feature';
import {localeContext} from '../../../lib/localization/server';
import { Button, Select, TextArea } from "../../ui";
export const dynamic='force-dynamic';
const FIT={close:'Muy cerca',building:'En construcción',far:'Camino largo',no_profile:'Sin perfil de referencia'} as const;

/** 5.3 · Internal mobility: roles that exist in your company vs. your validated evidence. */
export default async function Mobility({searchParams}:{searchParams:Promise<{saved?:string}>}){
 const account=await accountNavigation();if(!account)redirect('/login');
 const org=account.organization?.organization_id??null;
 if(!roleTrainingEnabled())notFound();
 if(!org)return <LocalizedContent><main className="wrap mobility-page"><header className="gx-heading"><h1>Movilidad interna</h1></header><p>La movilidad interna aparece cuando perteneces a una empresa en Garciloga. Puedes comparar puestos en <Link href="/diferenciadores">Career GPS</Link>.</p></main></LocalizedContent>;
 const training=await trainingPerson(account.user.id,org).catch(()=>null);
 // Counts only, from active employees; never names. Read server-side after membership is confirmed by trainingPerson.
 const members=training?await createAdminSupabase().from('organization_memberships').select('learning_position_key,member_kind').eq('organization_id',org).eq('active',true).limit(5000):null;
 if(!training||!members||members.error)return <LocalizedContent><main className="wrap mobility-page"><header className="gx-heading"><h1>Movilidad interna</h1></header><p role="status">No pudimos cargar los puestos de tu empresa. Inténtalo de nuevo.</p></main></LocalizedContent>;
 // Partners (B3.7) are not part of internal mobility counts.
 const keys=(members.data??[]).filter(m=>m.member_kind!=='partner').map(m=>m.learning_position_key as string|null);
 const roles=positionCounts(keys).filter(r=>r.key!==training.position&&Object.hasOwn(ROLE_WORKFLOWS,r.key));
 const rows=roles.map(r=>{const profile=training.profiles.find(p=>p.position_key===r.key)??null;const s=profile?competencyProfile(training.evidence,profile):null;
  const targets=s?s.competencies.filter(c=>c.expected!==null):[];const covered=targets.filter(c=>c.level>=(c.expected??0)&&c.count>=3).length;
  return {...r,title:ROLE_WORKFLOWS[r.key as keyof typeof ROLE_WORKFLOWS].title,covered,considered:targets.length,fit:mobilityFit(covered,targets.length),gaps:s?s.gaps:[]};})
  .sort((a,b)=>(b.considered?b.covered/b.considered:0)-(a.considered?a.covered/a.considered:0)||a.title.localeCompare(b.title));
 const advanced=growthAdvancedEnabled();
 const own=advanced?await workspaceUser():null;
 const saved=advanced&&own?await own.supabase.from('suite_career_targets')
  .select('target_position_key,motivation,updated_at').eq('organization_id',org).eq('user_id',account.user.id).maybeSingle():null;
 if(saved?.error)throw Error('CAREER_TARGET_UNAVAILABLE');
 const current=saved?.data??null;
 const selected=rows.find(row=>row.key===current?.target_position_key);
 const {locale}=await localeContext(),notice=await searchParams;
 const words={
 es:{title:'Mi meta de movilidad (privada)',explain:'Elige un puesto que ya exista en tu empresa y escribe por qué deseas desarrollarte hacia él. Esta preferencia no solicita una vacante, no cambia tu cargo y no es visible para tu responsable.',position:'Puesto de interés',why:'Motivo u objetivo personal (opcional)',save:'Guardar mi meta',clear:'Eliminar mi meta',saved:'Preferencia actualizada.',current:'Mi objetivo actual',recommended:'Competencias a practicar para ese objetivo',unavailable:'El puesto guardado ya no aparece en tu organización; puedes elegir otro.'},
 en:{title:'My private career goal',explain:'Select an existing company role and optionally describe your motivation. It is not a job application, role change or hiring prediction; your manager cannot see it.',position:'Role of interest',why:'Personal motivation (optional)',save:'Save my goal',clear:'Remove my goal',saved:'Preference updated.',current:'My current goal',recommended:'Skills to practice for this goal',unavailable:'The saved role is no longer available in your organization.'},
 pt:{title:'Minha meta privada de carreira',explain:'Escolha um cargo da empresa e descreva o seu objetivo. Não é uma candidatura nem muda sua função; sua liderança não vê esta preferência.',position:'Cargo de interesse',why:'Motivação pessoal (opcional)',save:'Guardar meta',clear:'Apagar meta',saved:'Preferência atualizada.',current:'Minha meta atual',recommended:'Competências para praticar',unavailable:'O cargo escolhido não está mais disponível.'},
 fr:{title:'Mon objectif professionnel privé',explain:'Choisissez un poste existant dans votre entreprise et expliquez votre motivation. Ce n’est ni une candidature ni un changement de poste; votre responsable ne voit pas ce choix.',position:'Poste souhaité',why:'Motivation personnelle (facultative)',save:'Enregistrer mon objectif',clear:'Supprimer mon objectif',saved:'Préférence enregistrée.',current:'Mon objectif actuel',recommended:'Compétences à pratiquer',unavailable:'Le poste enregistré n’est plus disponible.'}
 }[locale];
 return <LocalizedContent><main className="wrap mobility-page"><header className="gx-heading"><p className="gx-eyebrow">Desarrollo profesional</p><h1>Movilidad interna</h1></header>
  <p>Puestos que existen hoy en tu empresa, comparados con tu evidencia validada. Sirve para conversar con tu manager sobre tu desarrollo: no son vacantes, no predice contrataciones y nadie más ve esta comparación.</p>
  {advanced&&<section className="card" aria-labelledby="career-target-heading">
   <h2 id="career-target-heading">{words.title}</h2><p>{words.explain}</p>
   {notice.saved&&<p role="status">{words.saved}</p>}
   {current&&<p><strong>{words.current}:</strong> {selected?.title??words.unavailable}</p>}
   {current&&selected?.gaps?.length?<><h3>{words.recommended}</h3><ul>{selected.gaps.slice(0,5).map(g=><li key={g.key}>{g.name}</li>)}</ul></>:null}
   {rows.length>0&&<form action="/api/growth/mobility-target" method="post" style={{display:'grid',gap:12}}>
    <input type="hidden" name="organization_id" value={org}/>
    <Select label={words.position} name="target" defaultValue={selected?.key??rows[0].key} mark="required" options={[...rows.map((r) => ({ id: String(r.key), label: String(r.title) }))]} />
    <TextArea label={words.why} name="motivation" maxLength={1000} defaultValue={current?.motivation??''} rows={3} />
    <Button type="submit" name="action" value="save">{words.save}</Button>
   </form>}
   {current&&<form action="/api/growth/mobility-target" method="post" style={{marginTop:10}}>
    <input type="hidden" name="organization_id" value={org}/>
    <Button variant="secondary" type="submit" name="action" value="remove">{words.clear}</Button>
   </form>}
  </section>}
  {rows.length?<div className="grid grid2">{rows.map(r=><article className="card" key={r.key}><span className="pill">{FIT[r.fit]}</span><h2>{r.title}</h2>
   <p>{r.considered?`${r.covered} de ${r.considered} competencias del perfil ya cumplen.`:'Este puesto aún no tiene perfil de referencia.'}{r.people!==null?` · ${r.people} personas en este puesto`:''}</p>
   {r.gaps.length>0&&<><h3>Para acercarte</h3><ul>{r.gaps.map(g=><li key={g.key}>{g.name}{suggestedUnits(g.key as CompetencyKey)[0]?<> · <Link prefetch={false} href={`/role-training?organization_id=${org}&activity=${suggestedUnits(g.key as CompetencyKey)[0].key}`}>{suggestedUnits(g.key as CompetencyKey)[0].title}</Link></>:null}</li>)}</ul></>}
  </article>)}</div>:<p className="gds-empty-inline">Aún no hay otros puestos configurados en tu empresa.</p>}
  <p className="muted">Los conteos de personas se muestran solo con 3 o más en el puesto.</p>
  <p><Link className="btn secondary" href={`/growth?organization_id=${org}`}>Volver a desarrollo profesional</Link></p>
 </main></LocalizedContent>;
}
