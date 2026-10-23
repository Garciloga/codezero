import {enabledShowcase,pendingShowcase} from '../../lib/enterprise-showcase';

/** RV-3: capacidades empresariales activas (en /companies) o próximas (en /roadmap), según los interruptores del entorno. */
export default function EnterpriseShowcase({mode}:{mode:'available'|'upcoming'}){
 const items=mode==='available'?enabledShowcase():pendingShowcase();
 if(!items.length)return null;
 return <section className="public-section" aria-label={mode==='available'?'Capacidades para organizaciones':'Próximas capacidades para organizaciones'}>
  {mode==='available'?<><p className="public-eyebrow">Para organizaciones</p><h2>Talento interno e integraciones</h2><p>Disponibles según contrato, plan y permisos de cada organización.</p></>:<h2>Próximamente para organizaciones</h2>}
  <div className="grid grid3">{items.map(x=><article className="card" key={x.key}>{mode==='upcoming'&&<span className="pill">Próximamente</span>}<h3>{x.title}</h3><p>{x.text}</p></article>)}</div>
 </section>;
}
