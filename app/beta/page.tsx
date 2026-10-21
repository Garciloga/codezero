import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../lib/admin';
import {getServerUser} from '../../lib/supabase-server';
import {closedBetaEnabled} from '../../lib/operations-feature';
import {BETA_CONSENT_TEXT,BETA_AREAS,BETA_AREA_LABELS,BETA_STATUS_LABELS,type BetaStatus} from '../../lib/closed-beta';
import LocalizedContent from '../components/localization/server';
/** Participant page: consent, feedback and withdrawal. Invisible to non-participants. */
export default async function BetaPage({searchParams}:{searchParams:Promise<{result?:string}>}){
 if(!closedBetaEnabled())notFound();
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 const {data:participant}=await createAdminSupabase().from('beta_participants').select('status,consent_at').eq('user_id',user.id).maybeSingle();
 if(!participant)notFound();
 const {result}=await searchParams,status=participant.status as BetaStatus;
 return <LocalizedContent><main className="wrap">
  <h1>Beta cerrada de Garciloga</h1><p>Estado: <span className="pill">{BETA_STATUS_LABELS[status]}</span></p>
  {result&&<p role="status">{result==='saved'?'Gracias, quedó registrado.':result==='invalid'?'Escribe al menos cinco caracteres y elige una calificación.':'No se pudo guardar. Intenta más tarde.'}</p>}
  {status==='invited'&&<section className="card"><h2>Consentimiento</h2><p>{BETA_CONSENT_TEXT}</p><form action="/api/beta" method="post"><input type="hidden" name="action" value="consent"/><label><input type="checkbox" name="accept" value="1" required/>Acepto participar</label><button className="btn">Unirme a la beta</button></form></section>}
  {status==='active'&&<section className="card"><h2>Cuéntanos tu experiencia</h2><form action="/api/beta" method="post"><input type="hidden" name="action" value="feedback"/>
   <label>Área<select name="area">{BETA_AREAS.map(a=><option key={a} value={a}>{BETA_AREA_LABELS[a]}</option>)}</select></label>
   <label>Calificación<select name="rating" defaultValue="4">{[5,4,3,2,1].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
   <label>Comentario<textarea name="message" required minLength={5} maxLength={2000} rows={5}/></label><button className="btn">Enviar comentario</button></form></section>}
  {(status==='invited'||status==='active')&&<section className="card"><h2>Salir de la beta</h2><p className="muted">Tu cuenta y tu avance se conservan; solo dejas de participar.</p><form action="/api/beta" method="post"><input type="hidden" name="action" value="withdraw"/><button className="btn secondary">Retirarme</button></form></section>}
  <Link className="btn secondary" href="/dashboard">Volver a mi panel</Link>
 </main></LocalizedContent>;
}
