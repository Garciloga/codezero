import {notFound} from 'next/navigation';
import {internalCenterEnabled} from '../../../lib/internal-feature';
import {redirect} from 'next/navigation';
import {getServerUser} from '../../../lib/supabase-server';
import {getInternalAccess} from '../../../lib/internal-access';
import {localeContext} from '../../../lib/localization/server';
import {launchCopy} from '../../../lib/localization/launch';
import {evaluateLaunch} from '../../../lib/launch-readiness';
import {currentReleaseSha,loadLaunchEvidence} from '../../../lib/launch-evidence-server';
const tone={pass:'#067647',fail:'#b42318',blocked:'#b42318',invalid:'#b42318',stale:'#b54708',pending:'#667085'} as const;
export default async function Launch(){
 if(!internalCenterEnabled())notFound();
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 const access=await getInternalAccess(user.id);if(!access.permissions.has('engineering.view'))redirect('/internal');
 const t=launchCopy((await localeContext()).locale);
 const sha=currentReleaseSha();
 const loaded=sha?await loadLaunchEvidence(sha):{records:[],store:'none' as const,unavailable:false};
 const report=evaluateLaunch(sha??'',loaded.records);
 const status=loaded.unavailable?t.evidenceUnavailable:loaded.store==='supabase'?t.evidenceServer:loaded.store==='local'?t.evidenceLocal:t.evidenceNone;
 return <main className="wrap">
 <div className="nav"><div><span className="pill">{t.badge}</span><h1>{t.title}</h1><p className="muted">{t.intro}</p></div><a className="btn secondary" href="/internal">{t.back}</a></div>
 <section className="grid grid2">
  <div className="card"><div className="muted">{t.decision}</div><div className="stat" style={{color:report.decision==='GO'?tone.pass:tone.fail}}>{report.decision==='GO'?t.go:t.noGo}</div>
   <p>{report.passed}/{report.mandatory} {t.mandatory} · {report.percent} %</p><div className="bar" aria-hidden="true"><i style={{width:`${report.percent}%`}}/></div></div>
  <div className="card"><div className="muted">{t.sha}</div><p><code>{sha??t.unknownSha}</code></p><p className="muted" role={loaded.unavailable?'alert':'status'}>{status}</p><p className="muted"><code>npm run launch:gate</code></p></div>
 </section>
 {report.fronts.map(front=><section className="card" key={front.front} style={{marginTop:18}}>
  <h2>{front.front} · {t.fronts[front.front]}</h2>
  <p>{front.passed}/{front.mandatory} {t.mandatory} · {front.percent} %</p><div className="bar" aria-hidden="true"><i style={{width:`${front.percent}%`}}/></div>
  <ul style={{listStyle:'none',padding:0,display:'grid',gap:10,marginTop:16}}>{front.gates.map(r=><li key={r.gate.id} style={{display:'flex',gap:12,justifyContent:'space-between',flexWrap:'wrap'}}>
   <span><b>{t.gates[r.gate.id]??r.gate.title}</b> <span className="muted">· {t.kind[r.gate.kind]}{r.gate.mandatory?'':` · ${t.optional}`}</span>{r.gate.command&&!r.gate.command.startsWith('static:')&&<><br/><span className="muted">{t.command}: <code>{r.gate.command}</code></span></>}{r.reason&&<><br/><span className="muted">{t.reason}: <code>{r.reason}</code></span></>}</span>
   <span className="pill" style={{color:tone[r.state]}}>{t.state[r.state]}</span>
  </li>)}</ul>
 </section>)}
 <p className="muted" style={{marginTop:18}}>{t.caution}</p>
 </main>;
}
