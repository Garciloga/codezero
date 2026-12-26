import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {getServerUser} from "../../../../../lib/supabase-server";
import {requireOwner} from "../../../../../lib/admin";
import pack from "../../../../../docs/curriculum-drafts/2026-10/next-20261011.json";
export const dynamic="force-dynamic";
export const metadata={title:"Nuevas iniciativas · Borrador · Garciloga",robots:{index:false,follow:false}};
type Props={searchParams:Promise<{module?:string}>};
export default async function NewDrafts({searchParams}:Props){
 const {data:{user}}=await getServerUser();if(!user)redirect("/login");
 try{await requireOwner(user.id);}catch{notFound();}
 const q=await searchParams;
 const chosen=pack.modules.find(m=>m.key===q.module)??pack.modules[0];
 return <main className="wrap">
  <header className="nav"><div><header className="gx-heading"><p className="gx-eyebrow">Privado · No publicado</p><h1>Laboratorio editorial · 11 iniciativas</h1></header><p>Briefs de autoría sintética para revisión humana. Ninguna decisión genera progreso, certificados ni acciones laborales.</p></div><Link href="/admin/curriculum/drafts" className="btn secondary">Volver al editor</Link></header>
  <section className="card"><h2>Seleccionar propuesta</h2><div className="public-actions">{pack.modules.map(m=><Link key={m.key} className={"btn "+(m.key===chosen.key?"":"secondary")} href={"/admin/curriculum/drafts/next-20261011?module="+encodeURIComponent(m.key)}>{m.title}</Link>)}</div><p className="muted">Español: borrador. English, português y français: pendientes de revisión nativa; no activar beta como acreditado.</p></section>
  <section className="card"><span className="pill">Caso sintético · revisión pendiente</span><h2>{chosen.title}</h2><p><strong>Reutiliza:</strong> {chosen.reuse}</p><h3>Hechos del escenario</h3><p>{chosen.scenario.facts}</p><h3>Decisión profesional</h3><p>{chosen.scenario.decision}</p><ol type="A">{chosen.scenario.alternatives.map(a=><li key={a.id}><strong>{a.action}</strong><p><b>Consecuencia para siguiente fase:</b> {a.followup}</p></li>)}</ol><h3>Entregable verificable</h3><p>{chosen.deliverable}</p></section>
  <section className="card"><h2>Rúbrica y autorizaciones pendientes</h2><ul><li>Razonamiento: 25/100</li><li>Evidencia: 25/100</li><li>Impacto y alternativas: 20/100</li><li>Autoridad y privacidad: 15/100</li><li>Comunicación: 15/100</li></ul><p>Un error crítico bloquea el aprobado. Revisor humano independiente obligatorio.</p><p className="muted">Este inspector no registra aprobaciones; el dictamen se documenta en Notion antes de conectar datos.</p></section>
 </main>;
}
