import Link from "next/link";
import {redirect} from "next/navigation";
import {BookOpen,ChartColumnIncreasing,Cloud,Code2,Database,GraduationCap,Puzzle,Workflow} from "lucide-react";
import LocalizedContent from "../components/localization/server";
import AddonWaitlistButton from "../components/addon-waitlist-button";
import {workspaceUser} from "../../lib/workspace-server";
import {TECHNICAL_ADDON_OFFERS,technicalLegacyAccess} from "../../lib/technical-addon-offers";
import {translatedMetadata} from "../../lib/localization/metadata";
import styles from "./orbit-desktop.module.css";

export async function generateMetadata(){return translatedMetadata({title:"Programación · complemento técnico",robots:{index:false,follow:false}});}
export default async function TechnicalAddon(){
 const session=await workspaceUser();if(!session)redirect("/login");
 const [catalogResult,interests]=await Promise.all([
  session.supabase.from("addons").select("key,status").in("key",TECHNICAL_ADDON_OFFERS.map(o=>o.key)),
  session.supabase.from("addon_waitlist").select("addon_key").eq("user_id",session.user.id),
 ]);
 const catalog=new Map((catalogResult.data??[]).map(x=>[x.key,x.status]));
 const subscribed=new Set((interests.data??[]).map(x=>x.addon_key));
 const legacy=technicalLegacyAccess(session.profile.plan_name,session.profile.role);
 return <LocalizedContent><main className={"wrap technical-addon-hub "+styles.page}>
  <header className={"technical-addon-intro "+styles.hero}>
   <div className={styles.heroCopy}>
    <header className="gx-heading"><p className="gx-eyebrow">Especialización técnica opcional</p><h1>Programación, automatización e integraciones</h1></header>
    <p>Complementa la formación por puesto con habilidades técnicas. Esta especialización no condiciona el avance ni los exámenes de tus programas profesionales.</p>
    <div className={styles.heroActions}>
     <Link className="btn" prefetch={false} href="/learn/1">Continuar mi aprendizaje <span aria-hidden="true">→</span></Link>
     <Link className="btn secondary" prefetch={false} href="/practice">Explorar prácticas</Link>
    </div>
   </div>
   <div className={styles.heroGraphic} aria-hidden="true">
    <div className={styles.halo}/>
    <div className={styles.visualGrid}/>
    <div className={styles.codeWindow}>
     <div className={styles.windowHeader}><i/><i/><i/><span>GARCILOGA / TECH</span></div>
     <Code2 size={78} strokeWidth={1.45}/>
     <div className={styles.codeLines}><span/><span/><span/></div>
    </div>
    <div className={styles.cloudBadge}><Cloud size={34}/></div>
    <div className={styles.databaseBadge}><Database size={33}/></div>
    <div className={styles.workflowBadge}><Workflow size={33}/></div>
   </div>
  </header>
  <section className={"card "+styles.access} aria-label="Acceso técnico actual">
   <div className={styles.accessMark} aria-hidden="true"><GraduationCap size={29}/></div>
   <div className={styles.accessCopy}>
    <h2>Tu acceso actual no cambia</h2>
    <p>{legacy?"Tu plan actual conserva acceso a los quince niveles de programación con sus cuotas vigentes. No necesitas comprar otro complemento.":"Puedes continuar el primer nivel de programación sin contratar un complemento adicional."}</p>
    <div className={"public-actions "+styles.mobileActions}><Link className="btn" prefetch={false} href="/learn/1">Continuar mi aprendizaje</Link><Link className="btn secondary" prefetch={false} href="/practice">Explorar prácticas</Link></div>
   </div>
  </section>
  <section className={styles.benefits} aria-labelledby="technical-benefits-title">
   <h2 id="technical-benefits-title">¿Qué encontrarás aquí?</h2>
   <p>Desarrolla habilidades técnicas con recursos prácticos y aplicados a casos reales.</p>
   <div className={styles.benefitGrid}>
    <article className={styles.benefit}><span className={styles.benefitIcon} aria-hidden="true"><Code2/></span><h3>Practica con proyectos</h3><p>Desarrolla habilidades técnicas mediante ejercicios y casos del entorno profesional.</p></article>
    <article className={styles.benefit}><span className={styles.benefitIcon} aria-hidden="true"><Puzzle/></span><h3>Integra herramientas</h3><p>Conoce cómo conectar herramientas y trabajar con integraciones.</p></article>
    <article className={styles.benefit}><span className={styles.benefitIcon} aria-hidden="true"><ChartColumnIncreasing/></span><h3>Potencia tu perfil</h3><p>Complementa las competencias que desarrollas en tus programas profesionales.</p></article>
    <article className={styles.benefit}><span className={styles.benefitIcon} aria-hidden="true"><BookOpen/></span><h3>Aprende a tu ritmo</h3><p>Explora contenidos y prácticas que acompañan tu ruta de aprendizaje.</p></article>
   </div>
  </section>
  <section className={"technical-pricing "+styles.pricing} aria-labelledby="technical-prices-title"><h2 id="technical-prices-title">Precios aprobados · inscripción de interés</h2>
   <p className="muted">Estos precios todavía no generan cobros. La activación requiere validar alcance académico, derechos actuales, comprobantes, permisos y pagos de Stripe. No hay una fecha prometida.</p>
   <div className="grid grid3 technical-tier-grid">{TECHNICAL_ADDON_OFFERS.map(offer=>
    <article className="card" key={offer.key}>
     <span className="pill">Próximamente</span><h3>{offer.label}</h3>
     <p className="technical-tier-price">${offer.priceCents/100} <small>MXN / {offer.unit} / mes</small></p>
     <p>{offer.detail}</p>
     <p className="muted">{offer.minimumSeats>1?"Mínimo "+offer.minimumSeats+" personas. Cotización base independiente.":"Oferta individual. Sin pago por registrar interés."}</p>
     {catalogResult.error||interests.error?<p role="status">Lista de espera temporalmente no disponible.</p>:
      <AddonWaitlistButton addonKey={offer.key} enabled={catalog.get(offer.key)==="coming_soon"} initial={subscribed.has(offer.key)}/>}
    </article>
   )}</div>
  </section>
  <p><Link className="btn secondary" href="/modules">Ver otros complementos</Link></p>
 </main></LocalizedContent>;
}
