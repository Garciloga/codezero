import Link from 'next/link';
import {buttonClass} from '../../../../ui/button';
import {notFound,redirect} from 'next/navigation';
import {getServerUser} from '../../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {loadHarkatGeoAccounts,loadHarkatGeographies} from '../../../../../lib/harkat/communications-audience-server';
import {
 HARKAT_MAIL_LANGUAGE_NAMES,HARKAT_MAIL_LANGUAGES,
 harkatCountryName,harkatCountryOptions,isHarkatMailLanguage,isHarkatCountryCode,
 type HarkatMailLanguage
} from '../../../../../lib/harkat/communications-geography';
import HarkatGeoEditor from './geo-editor';
import '../../crm-premium.css';
import '../../crm-owner-premium.css';
import '../../crm-pro.css';
import '../communications.css';

export const dynamic='force-dynamic';
export const metadata={title:'Harkat · Países e idiomas',robots:{index:false,follow:false}};
type Params={q?:string;country?:string;language?:string;page?:string;result?:string};
const PAGE=40;

export default async function HarkatGeoPage({searchParams}:{searchParams:Promise<Params>}){
 const staff=await operationsStaff();
 if(!staff){
  const {data:{user}}=await getServerUser();
  if(!user)redirect('/login?next=/admin/crm/comunicaciones');
  notFound();
 }
 if(staff.profile.role!=='owner'||await supportSession())notFound();
 const sp=await searchParams;
 const q=String(sp.q??'').trim().slice(0,120).toLowerCase();
 const country=isHarkatCountryCode(sp.country)?sp.country:sp.country==='unknown'?'unknown':'';
 const lang=isHarkatMailLanguage(sp.language)?sp.language:'';
 const page=Math.max(1,Math.min(500,Number.parseInt(sp.page??'1',10)||1));
 let accounts:Awaited<ReturnType<typeof loadHarkatGeoAccounts>>=[];
 let locales:Awaited<ReturnType<typeof loadHarkatGeographies>>=[];
 let unavailable=false;
 try{[accounts,locales]=await Promise.all([
  loadHarkatGeoAccounts(createAdminSupabase()),loadHarkatGeographies(createAdminSupabase())
 ]);}catch{unavailable=true;}
 const geo=new Map(locales.map(g=>[g.account_id,g]));
 const counts=new Map<string,number>();
 for(const a of accounts){
  const g=geo.get(a.id);const key=g?g.country_code+'|'+g.locale:'unknown';
  counts.set(key,(counts.get(key)??0)+1);
 }
 const groups=[...counts.entries()].map(([key,count])=>{
  const [code,locale]=key.split('|');
  return {key,code,locale:locale??null,country:code==='unknown'?'Sin identificar':harkatCountryName(code),count};
 }).sort((a,b)=>b.count-a.count||a.country.localeCompare(b.country,'es'));
 const visible=accounts.filter(a=>{
  const g=geo.get(a.id);
  if(country==='unknown'&&g)return false;
  if(country&&country!=='unknown'&&g?.country_code!==country)return false;
  if(lang&&g?.locale!==lang)return false;
  if(q&&!a.name.toLowerCase().includes(q)&&!(a.crm_contacts??[]).some(c=>c.email?.toLowerCase().includes(q)))return false;
  return true;
 }).sort((a,b)=>a.name.localeCompare(b.name,'es')||a.id.localeCompare(b.id));
 const pages=Math.max(1,Math.ceil(visible.length/PAGE));
 const activePage=Math.min(page,pages);
 const items=visible.slice((activePage-1)*PAGE,activePage*PAGE);
 const params=new URLSearchParams();
 if(sp.q)params.set('q',q);
 if(country)params.set('country',country);
 if(lang)params.set('language',lang);
 const href=(p:number)=>'/admin/crm/comunicaciones/idiomas?'+new URLSearchParams([...params.entries(),['page',String(p)]]).toString();
 return <main className="wrap crm-x crm-owner-ui crm-communications">
  <header className="crm-head">
   <div className="gx-heading">
    <p className="gx-eyebrow">Harkat · Inteligencia comercial mundial</p>
    <h1>Países e idiomas</h1>
    <p className="crm-sub">Asigna el país real de cada empresa y el idioma para contactarla. Español, inglés, portugués y francés están disponibles; los demás idiomas usan inglés como alternativa sugerida. Nunca se estima un país por el dominio del correo.</p>
   </div>
   <nav className="crm-links"><Link href="/admin/crm/comunicaciones">Centro de comunicaciones</Link><Link href="/admin/crm">Harkat</Link></nav>
  </header>
  {sp.result==='saved'&&<p className="crm-card" role="status">País e idioma guardados. No se enviaron correos ni se cambió el consentimiento comercial.</p>}
  {sp.result==='invalid'&&<p className="crm-card" role="alert">No se pudo guardar. Verifica la empresa, el país ISO y el idioma.</p>}
  {sp.result==='unavailable'&&<p className="crm-card" role="alert">No está disponible el registro de geografía. Revisa la migración y vuelve a intentar.</p>}
  {unavailable?<section className="crm-card" role="alert">No pudimos consultar todas las empresas. No mostraremos resultados parciales.</section>:<>
   <section className="crm-card">
    <h2>Resumen mundial</h2>
    <div className="grid grid4" aria-label="Cobertura geográfica">
     <article className="crm-kpi"><small>Empresas de Harkat</small><b>{accounts.length}</b></article>
     <article className="crm-kpi"><small>Con país identificado</small><b>{accounts.length-(counts.get('unknown')??0)}</b></article>
     <article className="crm-kpi"><small>País sin identificar</small><b>{counts.get('unknown')??0}</b></article>
     <article className="crm-kpi"><small>Países identificados</small><b>{new Set(locales.map(x=>x.country_code)).size}</b></article>
    </div>
    <p className="crm-muted">Los conteos incluyen todas las empresas, tengan o no correo o consentimiento. Identificar un país no autoriza un envío masivo.</p>
    <h3>Tabla por país e idioma</h3>
    <div style={{overflowX:'auto'}}><table><thead><tr><th>País</th><th>Idioma a utilizar</th><th>Empresas</th><th>Ver cartera</th><th>Crear campaña por idioma</th></tr></thead>
    <tbody>{groups.map(g=><tr key={g.key}>
      <td>{g.country}{g.code!=='unknown'&&<small className="crm-muted"> ({g.code})</small>}</td>
      <td>{g.locale?HARKAT_MAIL_LANGUAGE_NAMES[g.locale as HarkatMailLanguage]:'Por definir'}</td>
      <td>{g.count}</td>
      <td><Link href={'/admin/crm/comunicaciones/idiomas?country='+g.code+(g.locale?'&language='+g.locale:'')}>Ver empresas</Link></td>
      <td>{g.locale?<Link href={'/admin/crm/comunicaciones?audience=prospects&category=marketing&language='+g.locale+'&country='+g.code}>Preparar campaña</Link>:'Clasifica el país primero'}</td>
    </tr>)}</tbody></table></div>
   </section>
   <section className="crm-card">
    <h2>Clasificar empresas</h2>
    <form method="get" className="grid grid2">
     <label>Buscar empresa o correo<input name="q" defaultValue={sp.q??''} maxLength={120} placeholder="Empresa o contacto"/></label>
     <label>País
      <select name="country" defaultValue={country}>
       <option value="">Todos los países</option><option value="unknown">Sin identificar</option>
       {harkatCountryOptions().map(c=><option key={c.code} value={c.code}>{c.name}</option>)}
      </select>
     </label>
     <label>Idioma
      <select name="language" defaultValue={lang}>
       <option value="">Todos los idiomas</option>
       {HARKAT_MAIL_LANGUAGES.map(x=><option key={x} value={x}>{HARKAT_MAIL_LANGUAGE_NAMES[x]}</option>)}
      </select>
     </label>
     <div><button className={buttonClass({})} type="submit">Filtrar tabla</button></div>
    </form>
    <p className="crm-muted">Se muestran {items.length} de {visible.length} empresas encontradas · página {activePage} de {pages}. Los datos de Apollo aparecerán cuando esa fuente proporcione explícitamente el país; los cambios manuales siempre tienen prioridad.</p>
    <div style={{overflowX:'auto'}}>
     <table><thead><tr><th>Empresa y contacto</th><th>País e idioma para correos</th><th>Fuente</th></tr></thead>
      <tbody>{items.map(a=>{
       const g=geo.get(a.id);
       return <tr key={a.id}>
        <td><strong>{a.name}</strong><small className="crm-muted" style={{display:'block'}}>{(a.crm_contacts??[]).slice(0,2).map(c=>c.email).filter(Boolean).join(' · ')||'Sin correo'} · {a.stage}</small></td>
        <td><HarkatGeoEditor accountId={a.id} countryCode={g?.country_code} locale={g?.locale} compact/></td>
        <td>{g?.source==='manual'?'Confirmado manualmente':g?.source==='apollo'?'Apollo':'Sin identificar'}</td>
       </tr>;
      })}</tbody>
     </table>
    </div>
    <nav className="crm-links" aria-label="Páginas de países e idiomas">
     {activePage>1&&<Link href={href(activePage-1)}>Anterior</Link>}
     {activePage<pages&&<Link href={href(activePage+1)}>Siguiente</Link>}
    </nav>
   </section>
  </>}
 </main>;
}
