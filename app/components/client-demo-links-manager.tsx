"use client";
import { useState, type FormEvent } from "react";
import { ArrowUpRight, Ban, Check, Copy, Link2, Plus, ShieldCheck } from "lucide-react";
import styles from "./client-demo-links-manager.module.css";

type DemoLink = {
  id: string; label: string; href: string; created_at: string; expires_at: string;
  revoked_at: string | null; views: number;
};
const durationOptions = [
  { hours: 1, label: "1 hora" },
  { hours: 24, label: "24 horas" },
  { hours: 72, label: "3 días" },
  { hours: 168, label: "7 días" },
  { hours: 336, label: "14 días" },
];

function linkStatus(link: DemoLink, now: number) {
  if (link.revoked_at) return "Revocado";
  if (new Date(link.expires_at).getTime() <= now) return "Vencido";
  return "Activo";
}

export default function ClientDemoLinksManager({initialLinks}:{initialLinks:DemoLink[]}) {
  const [links, setLinks] = useState(initialLinks);
  const [label, setLabel] = useState("Recorrido interactivo Garciloga");
  const [hours, setHours] = useState(24);
  const [focus,setFocus] = useState("prisma");
  const [mode,setMode] = useState("guiado");
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<string|null>(null);
  const [copied, setCopied] = useState<string|null>(null);
  const [message, setMessage] = useState("");
  const [now,setNow] = useState(Date.now());

  // Focus and mode are presentation-only query parameters; they cannot grant roles or bypass expiry.
  const publicUrl = (link: DemoLink) => {
    const url = new URL(link.href, window.location.origin);
    url.searchParams.set("focus",focus);
    url.searchParams.set("modo",mode);
    return url.toString();
  };

  async function create(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    setCreating(true); setMessage("");
    try {
      const response = await fetch("/api/admin/demo-links", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({label,hours}),
      });
      const result = await response.json();
      if (!response.ok || !result.link) throw new Error(response.status===429?"Límite de creación alcanzado. Vuelve a intentarlo después.":"No se pudo generar el enlace. Verifica tu sesión y vuelve a intentarlo.");
      setLinks(current => [result.link,...current].slice(0,100));
      setMessage("Enlace creado. Puedes copiarlo, enviarlo y revocarlo desde este panel.");
      setNow(Date.now());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo generar el enlace.");
    } finally { setCreating(false); }
  }

  async function copy(link:DemoLink) {
    try {
      await navigator.clipboard.writeText(publicUrl(link));
      setCopied(link.id);
      setMessage("Enlace copiado. Compártelo por WhatsApp, correo o LinkedIn.");
    } catch {
      setMessage("No se pudo copiar automáticamente. Abre el enlace y cópialo desde la barra de direcciones.");
    }
  }

  async function revoke(link:DemoLink) {
    if (revoking || linkStatus(link,now)!=="Activo") return;
    if (!window.confirm("¿Revocar este enlace? El cliente perderá acceso inmediatamente y no podrás reactivarlo.")) return;
    setRevoking(link.id);setMessage("");
    try {
      const response = await fetch("/api/admin/demo-links/"+encodeURIComponent(link.id),{
        method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:"{}",
      });
      const result = await response.json();
      if (!response.ok||!result.revoked) throw new Error("No se pudo revocar. Actualiza la página y comprueba su estado.");
      setLinks(current=>current.map(row=>row.id===link.id?{...row,revoked_at:result.revoked_at}:row));
      setMessage("Enlace revocado. Ya no permite nuevas visitas.");
      setNow(Date.now());
    } catch (error) { setMessage(error instanceof Error?error.message:"No se pudo revocar."); }
    finally{setRevoking(null);}
  }

  const active = links.filter(item=>linkStatus(item,now)==="Activo").length;
  const date=(value:string)=>new Date(value).toLocaleString("es-MX",{timeZone:"America/Mexico_City",dateStyle:"medium",timeStyle:"short"});
  return <div className={styles.wrapper}>
    <div className={styles.stats} aria-label="Estado de los enlaces">
      <div><strong>{active}</strong><span>Enlaces activos</span></div>
      <div><strong>{links.length}</strong><span>Enlaces registrados</span></div>
      <div><strong>{links.reduce((total,item)=>total+item.views,0)}</strong><span>Aperturas registradas</span></div>
    </div>
    <section className="card">
      <div className={styles.heading}><Plus size={21} aria-hidden="true"/><h2>Crear enlace de demostración</h2></div>
      <p className="muted">El enlace abre primero PRISMA Enterprise Experience: 48 personas ficticias, Team Leaders, organigramas, competencias, mapas de calor, decisiones, evolución, acciones y reportes. También conserva el recorrido individual de Valeria, planes y licencias. Todo se simula en el navegador.</p>
      <form onSubmit={create} className={styles.form}>
        <label>Nombre interno del enlace
          <input required maxLength={90} minLength={2} value={label} onChange={event=>setLabel(event.target.value)} placeholder="Ej. Presentación empresa Acme"/>
        </label>
        <label>Duración
          <select value={hours} onChange={event=>setHours(Number(event.target.value))}>
            {durationOptions.map(x=><option key={x.hours} value={x.hours}>{x.label}</option>)}
          </select>
        </label>
        <label>Experiencia inicial del cliente
          <select value={focus} onChange={event=>setFocus(event.target.value)}>
            <option value="prisma">Árbol de decisiones avanzado</option>
            <option value="liderazgo">Team Leaders y organigrama</option>
            <option value="suite">Suite empresarial completa</option>
            <option value="talent">Talent y headhunting</option>
            <option value="academia">Academia y desarrollo</option>
            <option value="individual">Experiencia individual</option>
          </select>
        </label>
        <label>Modo de presentación
          <select value={mode} onChange={event=>setMode(event.target.value)}>
            <option value="guiado">Recorrido guiado</option>
            <option value="libre">Exploración libre</option>
          </select>
        </label>
        <button disabled={creating} className="btn" type="submit"><Link2 size={17} aria-hidden="true"/> {creating?"Creando...":"Crear enlace temporal"}</button>
      </form>
      <p className="muted">El enfoque elegido se incorpora al enlace al copiarlo. Puedes cambiarlo antes de compartir cualquier enlace existente. El destinatario puede navegar por el escenario ficticio: estos parámetros no son permisos de acceso.</p>
      <p className={styles.note}><ShieldCheck size={16} aria-hidden="true"/> Solo el propietario crea y revoca enlaces. Caducan automáticamente, no permiten pagos y no exponen datos de usuarios reales.</p>
    </section>
    {message && <p role="status" className={styles.message}>{message}</p>}
    <section className="card">
      <div className={styles.heading}><Link2 size={21} aria-hidden="true"/><h2>Mis enlaces</h2></div>
      <p className="muted">Puedes volver a copiar enlaces activos. Los vencidos o revocados dejan de abrir el recorrido.</p>
      <div className={styles.list}>
        {links.map(link=>{
          const status=linkStatus(link,now);
          return <article key={link.id} className={styles.item}>
            <div className={styles.itemHead}>
              <div><strong>{link.label}</strong><span>Creado: {date(link.created_at)}</span></div>
              <span className={status==="Activo"?styles.active:styles.inactive}>{status}</span>
            </div>
            <div className={styles.meta}><span>Vence: {date(link.expires_at)} (CDMX)</span><span>{link.views} apertura{link.views===1?"":"s"}</span></div>
            <div className={styles.actions}>
              {status==="Activo"&&<><button type="button" className="btn secondary" onClick={()=>copy(link)}><Copy size={15}/> {copied===link.id?"Copiado":"Copiar enlace"}</button>
              <a className="btn secondary" target="_blank" rel="noopener noreferrer" href={publicUrl(link)}>Abrir <ArrowUpRight size={15}/></a>
              <button type="button" className={styles.revoke} disabled={revoking===link.id} onClick={()=>revoke(link)}><Ban size={15}/> {revoking===link.id?"Revocando...":"Revocar"}</button></>}
              {status!=="Activo"&&<span className={styles.closed}><Check size={15}/> Sin acceso</span>}
            </div>
          </article>;
        })}
        {links.length===0&&<p className="gds-empty-inline">Todavía no hay enlaces. Crea el primero para compartir el recorrido interactivo.</p>}
      </div>
    </section>
  </div>;
}
