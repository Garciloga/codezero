import { translatedMetadata } from '../../../lib/localization/metadata';
import LocalizedContent from "../../components/localization/server";
import PublicLink from "../../components/public-link";
import "../../design-system/tokens.css";
import "../../design-system/public-components.css";
import { publicMetadata } from "../../../lib/public-metadata";
import { PUBLIC_TERMS_VERSION } from "../../../lib/legal-document-version";

export async function generateMetadata() { return translatedMetadata(publicMetadata("Términos", "Consulta los Términos de uso de Garciloga.", "/terms")); }

export default function TermsPage() {
  return (
    <LocalizedContent><main className="wrap gds-page">
      <header className="gds-block gds-page-intro public-section gds-intro-row">
        <div><span className="pill">LEGAL</span><h1>Términos de uso</h1></div>
        <PublicLink className="btn secondary" href="/">Inicio</PublicLink>
      </header>
      <article className="gds-block gds-prose card">
        <p>Última actualización: {PUBLIC_TERMS_VERSION}.</p>

        <h2>Responsable del servicio</h2>
        <p>
          Garciloga es operado por <b>Isaac López García</b>, también identificado públicamente
          como <b>Isaac Garciloga</b>, en calidad de persona física con operación en
          Ciudad de México, México.
        </p>
        <p>
          Contacto general: <a href="mailto:codescerooficial@gmail.com">codescerooficial@gmail.com</a><br />
          Teléfono: <a href="tel:+525533881002">+52 55 3388 1002</a>
        </p>

        <h2>Objeto del servicio</h2>
        <p>
          Garciloga ofrece, según el plan y los módulos efectivamente habilitados, herramientas
          para el desarrollo profesional y de competencias: formación, ejercicios, simulación de
          decisiones, seguimiento y analítica. Para organizaciones puede incluir organigrama,
          gestión de personal, asistencia, seguimiento de tiempo y ausencias, documentos y
          otros flujos de trabajo. Garciloga Talent puede ofrecer búsqueda y selección de talento.
        </p>
        <p>
          Una funcionalidad anunciada, demostrativa, en pruebas o identificada como próximamente
          disponible no se considera parte del servicio contratado hasta que esté habilitada
          en el plan correspondiente. El alcance y las condiciones particulares de servicios
          empresariales u on demand se indican antes de su contratación.
        </p>

        <h2>Usuarios menores de edad</h2>
        <p>
          Garciloga puede ser utilizado por personas menores y mayores de 18 años. Cuando la persona
          usuaria sea menor de edad, deberá contar con la autorización y supervisión de su madre,
          padre o tutor legal cuando corresponda. La contratación de planes de pago por una persona
          menor deberá realizarse con autorización del adulto responsable.
        </p>

        <h2>Cuenta y acceso</h2>
        <p>
          Debes proporcionar información veraz, proteger tus credenciales y usar tu cuenta de
          forma personal salvo que un plan empresarial permita lo contrario. Podemos restringir
          cuentas ante uso abusivo, fraude, intentos de vulneración o incumplimiento de estos términos.
        </p>

        <h2>Espacios empresariales y datos del personal</h2>
        <p>
          Cada organización administra los accesos de sus integrantes conforme a los permisos
          disponibles. Quienes carguen documentos o datos de empleados y postulantes deben
          contar con las facultades y avisos correspondientes. Las métricas, evaluaciones y mapas
          de decisiones son herramientas de apoyo; no sustituyen una evaluación humana ni
          constituyen por sí solos una determinación laboral o profesional.
        </p>

        <h2>Suscripciones</h2>
        <p>
          Los planes de suscripción se cobran de forma recurrente mediante Stripe, de manera
          mensual o anual según la modalidad elegida y efectivamente disponible. La renovación
          es automática hasta que canceles. El precio, impuestos aplicables, moneda, periodicidad
          e importe final se presentan antes de confirmar el pago.
        </p>
        <p>
          Puedes administrar o solicitar la cancelación desde el portal de facturación disponible
          en tu perfil. La cancelación programada al cierre del ciclo evita la siguiente renovación,
          sin afectar el acceso del período ya cubierto, sujeto a las condiciones del plan.
          Los servicios de pago único, cuando se ofrezcan, deberán identificarse expresamente como tales.
          Consulta <PublicLink href="/refunds">Cancelaciones y reembolsos</PublicLink>.
        </p>

        <h2>Exámenes, diplomas y certificados incluidos</h2>
        <p>Los exámenes se incluyen dentro de la cuota y el contenido disponible de tu plan. No se cobran intentos por separado. Al agotar la cuota puedes esperar al siguiente periodo o cambiar de plan. Los diplomas y certificados se emiten sin cargo adicional al completar las lecciones, aprobar los exámenes y obtener la aprobación de los proyectos requeridos. No se pueden comprar para omitir requisitos.</p>
        <p>Los certificados ya emitidos se conservan al cancelar o bajar de plan. Publicar un enlace de verificación requiere consentimiento y puedes retirarlo desde Mis certificados.</p>
        <h2>Alcance de los certificados</h2>
        <p>Los documentos acreditan formación en Garciloga. No se presentan como títulos con reconocimiento oficial, licencias profesionales ni garantía de empleo. Los módulos identificados como Próximamente no forman parte de la entrega disponible ni generan derechos por apuntarse a una lista de espera.</p>
        <h2>Alcance de resultados y recomendaciones</h2>
        <p>
          Los cursos, evaluaciones, simulaciones, analíticas, recomendaciones y demás herramientas
          de Garciloga sirven como apoyo para el aprendizaje y la gestión. No garantizan empleos,
          ascensos, desempeños concretos ni resultados comerciales, y no sustituyen asesoría
          laboral, jurídica, médica, fiscal o profesional especializada.
        </p>

        <h2>Uso permitido</h2>
        <p>
          No puedes intentar acceder a datos de otros usuarios, eludir límites de plan, extraer
          soluciones privadas, interferir con la infraestructura o usar el servicio para actividades ilegales.
        </p>

        <h2>Disponibilidad</h2>
        <p>
          Podemos modificar, mantener o interrumpir temporalmente partes del servicio para mejorar
          seguridad, rendimiento o funcionalidad. Procuraremos minimizar interrupciones.
        </p>

        <h2>Legislación y jurisdicción aplicable</h2>
        <p>
          Estos términos se interpretarán conforme a la legislación aplicable en México. Para
          controversias que legalmente puedan someterse a elección de foro, las partes procurarán
          resolverlas en Ciudad de México, México, sin perjuicio de los derechos irrenunciables y
          mecanismos de protección al consumidor que correspondan por ley.
        </p>

        <h2>Cambios</h2>
        <p>
          Podemos actualizar estos términos. Los cambios materiales se reflejarán en esta página
          con una nueva fecha de actualización.
        </p>

        <p className="muted">
          Documento operativo provisional. Antes de un lanzamiento comercial amplio conviene una
          revisión legal y fiscal profesional.
        </p>
      </article>
    </main></LocalizedContent>
  );
}


