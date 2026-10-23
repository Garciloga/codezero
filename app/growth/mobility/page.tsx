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
export const dynamic='force-dynamic';
const FIT={close:'Muy cerca',building:'En construcción',far:'Camino largo',no_profile:'Sin perfil de referencia'} as const;

/** 5.3 · Internal mobility: roles that exist in your company vs. your validated evidence. */
export default async function Mobility(){
 const account=await accountNavigation();if(!account)redirect('/login');
 const org=account.organization?.organization_id??null;
 if(!roleTrainingEnabled())notFound();
 if(!org)return <LocalizedContent><main className="wrap mobility-page"><h1>Movilidad interna</h1><p>La movilidad interna aparece cuando perteneces a una empresa en Garciloga. Puedes comparar puestos en <Link href="/diferenciadores">Career GPS</Link>.</p></main></LocalizedContent>;
 const training=await trainingPerson(account.user.id,org).catch(()=>null);
 // Counts only, from active employees; never names. Read server-side after membership is confirmed by trainingPerson.
 const members=training?await createAdminSupabase().from('organization_memberships').select('learning_position_key,member_kind').eq('organization_id',org).eq('active',true).limit(5000):null;
 if(!training||!members||members.error)return <LocalizedContent><main className="wrap mobility-page"><h1>Movilidad interna</h1><p role="status">No pudimos cargar los puestos de tu empresa. Inténtalo de nuevo.</p></main></LocalizedContent>;
 // Partners (B3.7) are not part of internal mobility counts.
 const keys=(members.data??[]).filter(m=>m.member_kind!=='partner').map(m=>m.learning_position_key as string|null);
 const roles=positionCounts(keys).filter(r=>r.key!==training.position&&Object.hasOwn(ROLE_WORKFLOWS,r.key));
 const rows=roles.map(r=>{const profile=training.profiles.find(p=>p.position_key===r.key)??null;const s=profile?competencyProfile(training.evidence,profile):null;
  const targets=s?s.competencies.filter(c=>c.expected!==null):[];const covered=targets.filter(c=>c.level>=(c.expected??0)&&c.count>=3).length;
  return {...r,title:ROLE_WORKFLOWS[r.key as keyof typeof ROLE_WORKFLOWS].title,covered,considered:targets.length,fit:mobilityFit(covered,targets.length),gaps:s?s.gaps:[]};})
  .sort((a,b)=>(b.considered?b.covered/b.considered:0)-(a.considered?a.covered/a.considered:0)||a.title.localeCompare(b.title));
 return <LocalizedContent><main className="wrap mobility-page"><span className="pill">Desarrollo profesional</span><h1>Movilidad interna</h1>
  <p>Puestos que existen hoy en tu empresa, comparados con tu evidencia validada. Sirve para conversar con tu manager sobre tu desarrollo: no son vacantes, no predice contrataciones y nadie más ve esta comparación.</p>
  {rows.length?<div className="grid grid2">{rows.map(r=><article className="card" key={r.key}><span className="pill">{FIT[r.fit]}</span><h2>{r.title}</h2>
   <p>{r.considered?`${r.covered} de ${r.considered} competencias del perfil ya cumplen.`:'Este puesto aún no tiene perfil de referencia.'}{r.people!==null?` · ${r.people} personas en este puesto`:''}</p>
   {r.gaps.length>0&&<><h3>Para acercarte</h3><ul>{r.gaps.map(g=><li key={g.key}>{g.name}{suggestedUnits(g.key as CompetencyKey)[0]?<> · <Link prefetch={false} href={`/role-training?organization_id=${org}&activity=${suggestedUnits(g.key as CompetencyKey)[0].key}`}>{suggestedUnits(g.key as CompetencyKey)[0].title}</Link></>:null}</li>)}</ul></>}
  </article>)}</div>:<p>Aún no hay otros puestos configurados en tu empresa.</p>}
  <p className="muted">Los conteos de personas se muestran solo con 3 o más en el puesto.</p>
  <p><Link className="btn secondary" href={`/growth?organization_id=${org}`}>Volver a desarrollo profesional</Link></p>
 </main></LocalizedContent>;
}
