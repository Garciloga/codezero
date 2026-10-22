"use client";
import {useEffect,useRef,useState} from 'react';
import type {DiscoveredVacancy,DiscoveryQuery} from '../../lib/opportunity-discovery';

type ImportedRecord={id:string;kind:'vacancy';data:Record<string,unknown>;created_at:string;updated_at:string};
type Results={jobs:DiscoveredVacancy[];total:number;updatedAt:string|null;query:DiscoveryQuery};
export default function OpportunityDiscovery({targets=[],savedUrls,onImported}:{targets?:string[];savedUrls:string[];onImported:(records:ImportedRecord[])=>void}){
  const [query,setQuery]=useState(targets[0]??'');const [country,setCountry]=useState('MX');
  const [result,setResult]=useState<Results|null>(null);const [selected,setSelected]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
  const controller=useRef<AbortController|null>(null);const saved=new Set(savedUrls.map(u=>u.split(/[?#]/)[0].replace(/\/$/,'')));
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function run(action:'search'|'import',page=1,previous?:DiscoveryQuery){
    if(busy)return;setBusy(true);setMessage('');controller.current?.abort();const abort=new AbortController();controller.current=abort;
    try{
      const search=action==='import'?result?.query:{...(previous??{query,country}),page};if(!search)throw Error('Realiza una búsqueda primero.');
      const response=await fetch('/api/opportunities/discover',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...search,action,...(action==='import'?{ids:selected}:{})}),signal:AbortSignal.any([abort.signal,AbortSignal.timeout(25000)])});
      const body=await response.json();if(!response.ok)throw Error(body.error??'No se pudo completar la búsqueda.');
      if(action==='search'){setResult(body);setSelected([]);setMessage(body.jobs.length?'Selecciona las vacantes que quieras guardar.':'No hay resultados para esta búsqueda. Prueba otro puesto o cambia el país.');}
      else{onImported(body.records??[]);setSelected([]);setMessage(`${body.records?.length??0} vacantes guardadas${body.skipped?` · ${body.skipped} ya estaban en tu módulo`:''}.`);}
    }catch(e){if(!abort.signal.aborted)setMessage(e instanceof Error&&e.name==='TimeoutError'?'La consulta tardó demasiado. Puedes volver a buscar; si estabas guardando, revisa tu tablero antes de reintentar.':e instanceof Error?e.message:'No se pudo completar la solicitud.');}
    finally{if(!abort.signal.aborted)setBusy(false);}
  }
  const available=result?.jobs.filter(j=>!saved.has(j.url))??[];
  return <section className="opp-discovery" aria-labelledby="opp-discovery-title" aria-busy={busy}>
    <header><div><span className="opp-discovery-eyebrow">TU PRÓXIMO PASO PROFESIONAL</span><h2 id="opp-discovery-title">Descubre oportunidades</h2><p>Busca empleos remotos y guarda los que te interesen en tu tablero.</p></div><span className="opp-discovery-source">Fuente: <a href="https://himalayas.app" target="_blank" rel="noopener noreferrer">Himalayas ↗</a></span></header>
    <form className="opp-discovery-search" onSubmit={e=>{e.preventDefault();void run('search');}}>
      <label>Puesto o palabra clave<input required minLength={2} maxLength={120} value={query} onChange={e=>setQuery(e.target.value)} list="opp-search-targets" placeholder="Customer Success, Account Manager…" disabled={busy}/></label>
      <datalist id="opp-search-targets">{targets.map(t=><option key={t} value={t}/>)}</datalist>
      <label>País desde el que trabajarás<select value={country} onChange={e=>setCountry(e.target.value)} disabled={busy}><option value="MX">México</option><option value="">Todos los países</option><option value="ES">España</option><option value="CO">Colombia</option><option value="AR">Argentina</option><option value="CL">Chile</option><option value="US">Estados Unidos</option></select></label>
      <button className="btn" disabled={busy}>{busy?'Consultando…':'Buscar vacantes'}</button>
    </form>
    <p className="opp-meta">Catálogo actualizado cada 24 horas. Revisa ubicación, idioma y vigencia en la publicación original.</p>
    <p role="status" aria-live="polite" className="opp-discovery-message">{message}</p>
    {result&&<>
      <div className="opp-discovery-selection"><label className="opp-check"><input type="checkbox" disabled={busy||!available.length} checked={available.length>0&&available.every(j=>selected.includes(j.id))} onChange={e=>setSelected(e.target.checked?available.map(j=>j.id):[])}/>Seleccionar esta página</label><span>{selected.length} seleccionadas</span><button type="button" className="btn" disabled={busy||!selected.length} onClick={()=>void run('import')}>Guardar selección ({selected.length})</button></div>
      <div className="opp-discovery-results">{result.jobs.map(job=>{const exists=saved.has(job.url);return <article key={job.id} className="opp-discovery-card" data-selected={selected.includes(job.id)}>
        <label className="opp-discovery-pick"><input type="checkbox" checked={selected.includes(job.id)} disabled={busy||exists} onChange={e=>setSelected(s=>e.target.checked?[...s,job.id]:s.filter(id=>id!==job.id))}/><span>{exists?'Ya guardada':'Seleccionar'}<span className="sr-only"> {job.title} en {job.company}</span></span></label>
        <p className="opp-meta">{job.company}</p><h3>{job.title}</h3><p className="opp-meta">{job.location}</p>{job.salary&&<p className="opp-discovery-salary">{job.salary}</p>}{job.publishedOn&&<p className="opp-meta">Publicada: {job.publishedOn}</p>}
        <p className="opp-discovery-excerpt">{job.note}</p><a href={job.url} target="_blank" rel="noopener noreferrer">Ver en Himalayas ↗</a>
      </article>;})}</div>
      <nav className="opp-discovery-pagination" aria-label="Páginas de resultados"><button type="button" disabled={busy||result.query.page===1} onClick={()=>{setQuery(result.query.query);setCountry(result.query.country);void run('search',result.query.page-1,result.query);}}>Anterior</button><span>Página {result.query.page} · {result.total} resultados en la fuente</span><button type="button" disabled={busy||result.query.page>=20||result.query.page*20>=result.total} onClick={()=>{setQuery(result.query.query);setCountry(result.query.country);void run('search',result.query.page+1,result.query);}}>Siguiente</button></nav>
    </>}
  </section>;
}
