import LocalizedServer from "../../../components/localization/server";
import {localeContext} from "../../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../../lib/localization/shared";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor} from "../../../../lib/employee-documents/server";
import {getReceipt} from "../../../../lib/employee-documents/signatures-server";
import {documentsPageContext} from "../../../../lib/employee-documents/page-context";
import s from "../../documentos.module.css";

export const dynamic = "force-dynamic";
const when = (iso: string,tag="es-MX") => new Date(iso).toLocaleString(tag, {dateStyle: "long", timeStyle: "short", timeZone: "America/Mexico_City"}) + " (hora de la Ciudad de México)";

/**
 * Comprobante imprimible de un acuse o firma simple. Lo ve la persona y quien tiene acceso a su archivero.
 * Sin acceso o sin firma completada responde 404. No muestra IP ni dispositivo.
 */
export default async function ComprobantePage({params, searchParams}: {params: Promise<{id: string}>; searchParams: Promise<{empresa?: string}>}) {
  const {locale}=await localeContext();
  const [{id}, {empresa}] = await Promise.all([params, searchParams]);
  const ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const r = await getReceipt(actor, id);
  if (!r) notFound();
  return <LocalizedServer><main className={s.page}>
    <section className={s.hero}>
      <p className={s.eyebrow}>GARCILOGA · COMPROBANTE</p>
      <h1>{r.kind === "SIGN" ? "Comprobante de firma electrónica simple" : "Comprobante de acuse de recibo"}</h1>
      <p translate="no" className={s.lead}>{r.title}</p>
      <div className={s.heroActions + " " + s.noPrint}><Link className={s.ghostOnDark} href={"/documentos/firmas?empresa=" + encodeURIComponent(ctx.organizationId)}>Volver a firmas y acuses</Link></div>
    </section>
    <section className={s.panel + " " + s.receipt} aria-label="Detalle del comprobante">
      <dl>
        <dt>Documento</dt><dd translate="no">{r.fileName}</dd>
        <dt>Huella SHA-256</dt><dd className={s.mono}>{r.sha256}</dd>
        <dt>Persona</dt><dd translate="no">{r.signerName}</dd>
        {r.typedName && <><dt>Nombre escrito</dt><dd translate="no">{r.typedName}</dd></>}
        <dt>Fecha y hora</dt><dd>{when(r.signedAt,LANGUAGE_TAGS[locale])}</dd>
        <dt>Solicitado por</dt><dd><span translate="no">{r.requestedByName}</span> · {when(r.requestedAt,LANGUAGE_TAGS[locale])}</dd>
        <dt>Método</dt><dd>Confirmación con sesión autenticada</dd>
        <dt>Versión del texto</dt><dd>{r.consentVersion}</dd>
        <dt>Referencia</dt><dd className={s.mono}>{r.requestId}</dd>
      </dl>
      <p className={s.muted}>Texto que la persona aceptó:</p>
      <blockquote translate="no" className={s.quote}>{r.consentText}</blockquote>
      <p className={s.muted}>Esta es una firma electrónica simple: acredita quién confirmó, cuándo y sobre qué versión exacta del documento (la huella SHA-256 cambia si se modifica un solo byte). No es firma electrónica avanzada (e.firma) ni constancia de conservación NOM-151. Si necesitas ese nivel para un contrato laboral o un finiquito, consúltalo con un especialista laboral.</p>
    </section>
  </main></LocalizedServer>;
}
