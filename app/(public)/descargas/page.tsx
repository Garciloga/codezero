import {ANDROID_PREVIEW} from '../../../lib/android-preview-build';
import Link from "next/link";
import LocalizedContent from "../../components/localization/server";
import { translatedMetadata } from "../../../lib/localization/metadata";
import { publicMetadata } from "../../../lib/public-metadata";
import { verifiedAndroidRelease } from "../../../lib/verified-mobile-release";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return translatedMetadata(publicMetadata("Descarga Garciloga", "Android, Google Play y App Store: canales oficiales y estado de disponibilidad.", "/descargas"));
}
export default async function DownloadsPage() {
  const apk = await verifiedAndroidRelease();
  return <LocalizedContent><main className="wrap">
    <section className="public-section">
      <span className="pill">GARCILOGA EN TU TELÉFONO</span>
      <h1>Descarga Garciloga</h1>
      <p className="muted">Descarga la versión Android aprobada de Garciloga y continúa tu aprendizaje individual o con tu equipo.</p>
      <div className="grid grid3" style={{marginTop:20}}>
        <article className="card">
          <span className="pill">Android</span><h2>APK oficial</h2>
          {apk ? <>
            <p>Versión {apk.version}. Versión aprobada para distribución directa. Instalación manual desde este sitio.</p>
            <a className="btn accent" href="/descargas/android.apk" download={`Garciloga-${apk.version}.apk`}>Descargar APK para Android</a>
            <p className="muted" style={{fontSize:12,overflowWrap:"anywhere"}}>SHA-256: <code>{apk.sha256}</code></p>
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
      {ANDROID_PREVIEW.ready&&<section className="card public-section"><h2>Android de prueba</h2><p>Versión de prueba con firma de desarrollo. Se instala como Garciloga Prueba y no reemplaza la app habitual. Conecta con la plataforma de producción.</p><a className="btn accent" href={ANDROID_PREVIEW.url} download>Descargar Android de prueba</a><p className="muted">SHA-256: <code>{ANDROID_PREVIEW.sha256}</code></p></section>}
      <section className="card public-section"><h2>Cómo instalar y actualizar</h2><ol><li>Descarga el APK desde el botón de esta página en tu dispositivo Android.</li><li>Abre el archivo y autoriza la instalación desde tu navegador si Android lo solicita.</li><li>Instala o actualiza Garciloga e inicia sesión con tu cuenta habitual.</li></ol><p>Si ya tienes esta versión instalada, no necesitas reinstalar para recibir los cambios del contenido web conectado. Cierra y vuelve a abrir la app para recargar.</p><p>Si Android rechaza la instalación, conserva la app existente y contacta a soporte con el mensaje mostrado. No necesitas desactivar Play Protect.</p></section><p className="muted">El cliente Android requiere Internet para acceder a las funciones habilitadas de la plataforma. No desactives las protecciones de tu dispositivo para instalarlo.</p>
      <Link className="btn secondary" href="/help">Centro de ayuda</Link>
    </section>
  </main></LocalizedContent>;
}

