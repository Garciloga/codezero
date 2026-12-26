import PublicLink from "../../components/public-link";
import "../../design-system/tokens.css";
import "../../design-system/public-components.css";
import LocalizedContent from "../../components/localization/server";
import AnalyticsConsentControls from "../../components/analytics-consent-controls";
import {translatedMetadata} from "../../../lib/localization/metadata";
import {publicMetadata} from "../../../lib/public-metadata";

export async function generateMetadata() {
  return translatedMetadata(publicMetadata(
    "Cookies y tecnologías de almacenamiento",
    "Conoce las preferencias y el uso de almacenamiento de Garciloga.",
    "/cookies"
  ));
}

export default function CookiesPage(){
  return <LocalizedContent><main className="wrap gds-page">
    <header className="gds-block gds-page-intro public-section gds-intro-row">
      <div><span className="pill">PRIVACIDAD</span><h1>Cookies y almacenamiento</h1></div>
      <PublicLink className="btn secondary" href="/privacy">Aviso de privacidad</PublicLink>
    </header>
    <article className="gds-block gds-prose card">
      <h2>Almacenamiento necesario</h2>
      <p>La aplicación usa mecanismos de sesión y almacenamiento del navegador para autenticación,
        seguridad y preferencias de visualización. Algunas integraciones, como el proveedor de
        pagos cuando se inicia una operación, pueden utilizar sus propias tecnologías.</p>
      <h2>Medición opcional de páginas públicas</h2>
      <p>Medimos opcionalmente visitas a Inicio, Planes, Registro y Roadmap. Sin tu aceptación,
        el componente de medición pública no envía esos eventos ni guarda su marca de sesión.
        Puedes cambiar la decisión aquí cuando quieras.</p>
      <AnalyticsConsentControls mode="settings"/>
      <h2>Registros operativos de personas con cuenta</h2>
      <p>La medición opcional de visitantes es distinta de los registros de seguridad,
        facturación, asistencia y actividad dentro de una cuenta, según el módulo utilizado.
        Estos registros tienen las finalidades y derechos descritos en
        {" "}<PublicLink href="/privacy">el Aviso de privacidad</PublicLink>.
        El inventario técnico de terceros y la clasificación completa de almacenamiento
        siguen sujetos a auditoría.</p>
    </article>
  </main></LocalizedContent>;
}
