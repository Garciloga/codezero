import Link from "next/link";
import LocalizedContent from "../../components/localization/server";
import { translatedMetadata } from "../../../lib/localization/metadata";
import { publicMetadata } from "../../../lib/public-metadata";
import { getAndroidApkRelease } from "../../../lib/mobile-downloads.mjs";
export async function generateMetadata() {
  return translatedMetadata(publicMetadata("Descarga Garciloga", "Android, Google Play y App Store: canales oficiales y estado de disponibilidad.", "/descargas"));
}
export default function DownloadsPage() {
  const apk = getAndroidApkRelease();
  return <LocalizedContent><main className="wrap">
    <section className="public-section">
      <span className="pill">GARCILOGA EN TU TELÉFONO</span>
      <h1>Descarga Garciloga</h1>
      <p className="muted">Estamos preparando nuestros canales de distribución. Consulta aquí la disponibilidad real antes de instalar.</p>
      <div className="grid grid3" style={{marginTop:20}}>
        <article className="card">
          <span className="pill">Android</span><h2>APK oficial</h2>
          {apk ? <>
            <p>Versión {apk.version}. Instalación manual desde una fuente oficial verificada.</p>
            <p>{apk.channel === 'beta' ? 'Versión de prueba (beta)' : 'Versión de distribución'}. {apk.signing === 'debug' ? 'Firma Android Debug: no es una versión comercial.' : 'Firma de distribución.'}</p>
            <p className="muted">{apk.sizeBytes.toLocaleString('es-MX')} bytes · <time dateTime={apk.releasedAt}>{apk.releasedAt}</time></p>
            <a className="btn accent" href="/descargas/android.apk">Descargar APK para Android</a>
            <p className="muted" style={{fontSize:12,overflowWrap:"anywhere"}}>SHA-256: <code>{apk.sha256}</code></p>
            <p>Descarga el archivo, compara su SHA-256 y abre el instalador desde tus descargas. Autoriza esta fuente únicamente si confías en ella y vuelve a desactivar ese permiso al terminar.</p>
          </> : <>
            <p>La descarga directa se habilitará cuando el archivo haya superado las verificaciones de seguridad, firma e instalación.</p>
            <p className="muted" role="status">Descarga temporalmente no disponible.</p>
          </>}
        </article>
        <article className="card"><span className="pill">Próximamente</span><h2>Google Play</h2>
          <p>Publicaremos aquí el enlace oficial una vez aprobada la aplicación en Google Play.</p>
        </article>
        <article className="card"><span className="pill">Próximamente</span><h2>App Store (iPhone)</h2>
          <p>La versión de iOS aún no está publicada. Aquí aparecerá el enlace oficial cuando esté disponible.</p>
        </article>
      </div>
      <p className="muted">El cliente Android requiere Internet para acceder a las funciones habilitadas de la plataforma. No desactives las protecciones de tu dispositivo para instalarlo.</p>
      <Link className="btn secondary" href="/help">Centro de ayuda</Link>
    </section>
  </main></LocalizedContent>;
}
