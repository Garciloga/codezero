import {ANDROID_PREVIEW} from '../../../lib/android-preview-build';
import Link from "next/link";
import LocalizedContent from "../../components/localization/server";
import { translatedMetadata } from "../../../lib/localization/metadata";
import { publicMetadata } from "../../../lib/public-metadata";
import { verifiedAndroidRelease } from "../../../lib/verified-mobile-release";
import AndroidWebInstall from "../../components/android-web-install";
import {ANDROID_PUBLIC_BETA} from "../../../lib/android-public-beta.mjs";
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
      <p className="muted">Tienes dos opciones: instalar Garciloga como aplicación web o descargar una APK beta nativa para probarla y enviarnos comentarios. La beta es experimental y diferente del instalador comercial.</p>
      <section className="card g-download-install-card" aria-label="Instalación Android desde navegador"><span className="pill">DISPONIBLE PARA ANDROID</span><h2>Garciloga en tu pantalla de inicio</h2><p>Usa Garciloga con su diseño oficial en un acceso independiente, sin descargar archivos de fuentes desconocidas.</p><AndroidWebInstall/></section>
      <section className="card public-section" aria-labelledby="beta-apk-heading" style={{marginTop:24,border:"1px solid var(--vivo-primary,#09634d)",borderRadius:20}}>
        <span className="pill">BETA PÚBLICA · ANDROID</span>
        <h2 id="beta-apk-heading">Prueba el APK Android de Garciloga</h2>
        <p><strong>Versión beta 1.3.0</strong> (compilación debug con firma de desarrollo). Es una versión de evaluación, no una versión certificada para Google Play ni una actualización oficial de la aplicación.</p>
        <p>Esta beta permite explorar Garciloga y enviarnos comentarios. Requiere Internet y puede contener errores. <strong>Si ya instalaste la 1.3.2, no la sustituyas por esta versión anterior.</strong> Su firma puede ser incompatible con otras compilaciones y Android puede impedir actualizarla directamente.</p>
        <div className="public-actions" style={{display:"flex",flexWrap:"wrap",gap:10}}>
          <a className="btn accent" href={ANDROID_PUBLIC_BETA.publicPath} download={ANDROID_PUBLIC_BETA.filename}>Descargar APK beta 1.3.0</a>
          <Link prefetch={false} className="btn secondary" href="/contact">Compartir comentarios de la beta</Link>
        </div>
        <p className="muted" style={{fontSize:12,overflowWrap:"anywhere",marginTop:12}}>Archivo: {ANDROID_PUBLIC_BETA.filename} · Tamaño: {(ANDROID_PUBLIC_BETA.size/1024/1024).toFixed(2)} MB</p>
        <p className="muted" style={{fontSize:12,overflowWrap:"anywhere"}}>SHA-256 verificado: <code>{ANDROID_PUBLIC_BETA.sha256}</code></p>
        <p className="muted">Instálala solo si aceptas participar en la beta. Verifica que la descarga provenga de Garciloga, sigue las advertencias de Android y no desactives Play Protect.</p>
      </section>
      <div className="grid grid3" style={{marginTop:20}}>
        <article className="card">
          <span className="pill">Android · Archivo instalable</span><h2>APK de distribución</h2>
          {apk ? <>
            <p>Versión {apk.version}. Versión aprobada para distribución directa. Instalación manual desde este sitio.</p>
            <a className="btn accent" href="/descargas/android.apk" download={`Garciloga-${apk.version}.apk`}>Descargar APK para Android</a>
            <p className="muted" style={{fontSize:12,overflowWrap:"anywhere"}}>SHA-256: <code>{apk.sha256}</code></p>
          </> : <>
            <p>El APK nativo aún no cuenta con una versión de distribución que supere la verificación de firma e integridad. La compilación de depuración 1.3.2 no se publica como instalador oficial.</p>
            <p className="muted" role="status">APK comercial: pendiente de firma de distribución. Mientras tanto, utiliza la instalación web o la beta opcional.</p>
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
      <section className="card public-section"><h2>Cómo instalar y actualizar</h2><ol><li>Desde Chrome para Android, pulsa «Instalar Garciloga desde el navegador» y acepta la instalación si aparece la solicitud.</li><li>Si Chrome no ofrece el aviso, abre su menú ⋮ y selecciona «Instalar aplicación» o «Añadir a pantalla de inicio».</li><li>Para probar la APK beta, usa el botón de descarga y sigue las instrucciones de Android; no reemplaces una versión 1.3.2 instalada por esta 1.3.0. El APK comercial aparecerá aquí cuando esté firmado.</li></ol><p>Si ya usas la aplicación Android, no necesitas reinstalar para recibir los cambios del contenido web conectado. Cierra y vuelve a abrir la app para recargar.</p><p>Si Android rechaza la instalación, conserva la app existente y contacta a soporte con el mensaje mostrado. No necesitas desactivar Play Protect.</p></section><p className="muted">El cliente Android requiere Internet para acceder a las funciones habilitadas de la plataforma. No desactives las protecciones de tu dispositivo para instalarlo.</p>
      <Link className="btn secondary" href="/help">Centro de ayuda</Link>
    </section>
    <style>{`.g-download-install-card{margin-top:24px;border-radius:24px;border-color:color-mix(in srgb,var(--vivo-primary,#09634d) 25%,var(--vivo-surface));background:linear-gradient(125deg,color-mix(in srgb,var(--vivo-primary,#09634d) 9%,var(--vivo-surface)),var(--vivo-surface));}.g-download-web-install{display:flex;flex-direction:column;align-items:flex-start;gap:10px}.g-download-web-install .btn{border-radius:999px}.g-download-web-install p{margin:0;max-width:68ch}`}</style>
  </main></LocalizedContent>;
}

