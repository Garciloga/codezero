import LocalizedContent from "../components/localization/server";
import Link from "next/link";
import {redirect} from "next/navigation";
import {randomUUID} from "node:crypto";
import {createServerSupabase} from "../../lib/supabase-server";

// Privacy requests use the existing authenticated, rate-limited ticket pipeline.
// No deletion or data export is performed by submitting this form.
export default async function PrivacyRequestsPage({searchParams}: {searchParams: Promise<{error?: string}>}) {
  const {error} = await searchParams;
  const supabase = await createServerSupabase();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return <LocalizedContent><main className="wrap">
    <div className="nav">
      <div><span className="pill">PRIVACIDAD</span><h1>Mis solicitudes de privacidad</h1>
      <p className="muted">Solicita acceso, rectificación, cancelación u oposición al tratamiento de tus datos personales.</p></div>
      <Link className="btn secondary" href="/profile">Volver a mi cuenta</Link>
    </div>
    {error === "attachments" && <p role="alert" className="card notice-error">
      Por tu seguridad no admitimos archivos ni fotografías en las solicitudes de privacidad.
      Envía únicamente una descripción breve y sin datos sensibles.
    </p>}
    <section className="card" style={{maxWidth:760}}>
      <h2>Crear una solicitud</h2>
      <p>La solicitud se registrará como un caso privado de soporte asociado a tu cuenta.
        No borra datos automáticamente ni modifica tu suscripción. Revisaremos tu identidad,
        el origen de los datos y las obligaciones de conservación antes de resolverla.</p>
      <form action="/api/support/tickets" method="post" encType="multipart/form-data"
        style={{display:"grid",gap:14,marginTop:18}}>
        <input type="hidden" name="request_id" value={randomUUID()}/>
        <input type="hidden" name="category" value="privacidad"/>
        <input type="hidden" name="affected_module" value="account"/>
        <label htmlFor="privacy-request-type"><b>¿Qué deseas solicitar?</b></label>
        <select id="privacy-request-type" name="subject" required
          style={{padding:12,borderRadius:10,border:"1px solid #b9c9c4"}}>
          <option value="Privacidad · Acceso a mis datos">Acceso a mis datos</option>
          <option value="Privacidad · Rectificación de mis datos">Rectificación de datos</option>
          <option value="Privacidad · Cancelación de mis datos">Cancelación o eliminación de datos</option>
          <option value="Privacidad · Oposición al tratamiento">Oposición al tratamiento</option>
          <option value="Privacidad · Revocación del consentimiento">Revocación del consentimiento</option>
        </select>
        <label htmlFor="privacy-request-description"><b>Información necesaria para localizar los datos</b></label>
        <textarea id="privacy-request-description" name="description" rows={4}
          minLength={10} maxLength={2000} required
          placeholder="Indica si se trata de tu cuenta, una postulación o datos aportados por una empresa. No compartas documentos de identidad aquí."
          style={{padding:12,borderRadius:10,border:"1px solid #b9c9c4"}}/>
        <p className="muted" style={{fontSize:13}}>No incluyas contraseñas, expedientes médicos,
        números de identificación, documentos personales ni información confidencial.
        Si necesitamos acreditar tu identidad, te daremos instrucciones por un canal adecuado.</p>
        <button className="btn" type="submit">Enviar solicitud de privacidad</button>
      </form>
    </section>
    <section className="card" style={{marginTop:18,maxWidth:760}}>
      <h2>Seguimiento y otros canales</h2>
      <p>Consulta el estado y las respuestas desde <Link href="/help/tickets">Mis casos de soporte</Link>.
        También puedes ejercer tus derechos por el canal indicado en el
        {" "}<Link href="/privacy">Aviso de privacidad</Link>. Cuando los datos procedan de una
        empresa cliente, la respuesta puede requerir coordinación con esa organización.</p>
      <p>Descarga los datos disponibles de tu cuenta desde <Link href="/profile">Mi cuenta</Link>.
        Esta descarga no equivale a la eliminación de datos.</p>
    </section>
  </main></LocalizedContent>;
}
