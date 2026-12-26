import { translatedMetadata } from '../../../lib/localization/metadata';
import LocalizedContent from "../../components/localization/server";
import PublicLink from "../../components/public-link";
import "../../design-system/tokens.css";
import "../../design-system/public-components.css";
import { publicMetadata } from "../../../lib/public-metadata";
import { PUBLIC_REFUNDS_VERSION } from "../../../lib/legal-document-version";

export async function generateMetadata() { return translatedMetadata(publicMetadata("Cancelaciones y reembolsos", "Consulta las condiciones de cancelación, reembolsos y contacto de facturación de Garciloga.", "/refunds")); }

export default function RefundsPage() {
  return (
    <LocalizedContent><main className="wrap gds-page">
      <header className="gds-block gds-page-intro public-section gds-intro-row">
        <div><span className="pill">FACTURACIÓN</span><h1>Cancelaciones y reembolsos</h1></div>
        <PublicLink className="btn secondary" href="/pricing">Planes</PublicLink>
      </header>
      <article className="gds-block gds-prose card">
        <p>Última actualización: {PUBLIC_REFUNDS_VERSION}.</p>

        <p>
          Esta política aplica a Garciloga, operado por <b>Isaac López García</b>{' '}
          (<b>Isaac Garciloga</b>), persona física con operación en Ciudad de México, México.
        </p>

        <h2>Cancelación y renovación</h2>
        <p>
          Las suscripciones disponibles se renuevan automáticamente cada mes o cada año,
          según la periodicidad elegida al contratar. La fecha, moneda y monto aplicable
          se muestran antes de confirmar el pago. Puedes gestionar la cancelación desde
          Perfil → Administrar suscripción, mediante el portal de facturación.
        </p>
        <p>
          Cuando la cancelación se programa al terminar el ciclo ya pagado, se mantiene
          el acceso correspondiente hasta la fecha de finalización. La cancelación impide
          la siguiente renovación de ese plan; el acceso restante depende de los demás
          planes o servicios que conserves. Revisa el estado de la cancelación en tu perfil.
        </p>

        <h2>Reembolsos</h2>
        <p>
          Salvo que la legislación aplicable exija otra cosa, los periodos ya iniciados no se
          reembolsan automáticamente. Si detectas un cobro duplicado, un error técnico o un cargo
          no reconocido, se revisará caso por caso.
        </p>

        <h2>Servicios de pago único</h2>
        <p>
          Los servicios on demand o de contratación independiente, cuando estén disponibles,
          mostrarán sus condiciones particulares, importe total y reglas de cancelación antes
          del pago. No se consideran suscripciones recurrentes salvo indicación expresa.
        </p>

        <h2>Pagos fallidos</h2>
        <p>
          Stripe puede reintentar cobros fallidos. Durante ese proceso, Garciloga puede mostrar
          el estado de facturación correspondiente y solicitar la actualización del método de pago.
        </p>

        <h2>Exámenes y certificados</h2>
        <p>No existe una compra separada de exámenes ni certificados. Sus condiciones dependen del contenido y cuotas del plan. La cancelación de la suscripción no elimina certificados ya emitidos. Un resultado no aprobado no genera por sí solo un cargo adicional.</p>
        <h2>Contacto de facturación</h2>
        <p>
          Para dudas sobre cobros o cancelaciones escribe a
          {" "}<a href="mailto:codescerooficial@gmail.com">codescerooficial@gmail.com</a>
          {" "}o llama al <a href="tel:+525533881002">+52 55 3388 1002</a>.
        </p>

        <p className="muted">
          Política operativa provisional. Debe revisarse con asesoría legal y fiscal antes de un
          lanzamiento comercial general.
        </p>
      </article>
    </main></LocalizedContent>
  );
}


