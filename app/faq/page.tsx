import LocalizedContent from "../components/localization/server";
import PublicLink from "../components/public-link";
import "../design-system/tokens.css";
import "../design-system/public-components.css";
import PublicHeader from "../components/public-header";
import PublicFooter from "../components/public-footer";
import {getServerUser} from "../../lib/supabase-server";
import {translatedMetadata} from "../../lib/localization/metadata";
import {publicMetadata} from "../../lib/public-metadata";
export async function generateMetadata(){return translatedMetadata(publicMetadata("Preguntas frecuentes","Resuelve tus dudas sobre programas, precios, suscripciones, idiomas y privacidad.","/faq"));}

const faqs = [
  {q: "¿Qué puedo hacer con asistencia y documentos?", a: "Registra entradas, salidas y pausas, consulta horarios y solicita ausencias según tu acceso. El archivero organiza documentos por persona y permite solicitar acuse o firma simple; no es e.firma avanzada ni NOM-151."},
  {q: "¿Hay checklists de incorporación y salida?", a: "Sí. La incorporación y el offboarding reúnen tareas y responsables. Completar un checklist de salida no cancela automáticamente licencias, contratos ni pagos."},
  {q: "¿Sigue disponible el plan anual?", a: "Sí. Starter y Pro conservan modalidades mensual y anual. Consulta el importe vigente y los impuestos en Precios antes de confirmar."},

  {q: "¿Qué es Garciloga y para quién es?", a: "Garciloga es una Workforce Development & Skills Intelligence Suite: integra Academia, Prisma, competencias con evidencias, Growth Suite, analítica, soluciones empresariales y Garciloga Talent. El catálogo público reúne Customer Success, Onboarding, Account Manager, Customer Support, Tech Support, Key Account Manager, Product Specialist, Project Manager y Managers y Team Leads."},
  {q: "¿Garciloga Talent es una bolsa de empleo?", a: "No. Las empresas solicitan búsqueda y evaluación de posiciones del catálogo; Garciloga opera el headhunting y presenta candidatos con consentimiento."},
  {q: "¿Qué son Harkat y finanzas?", a: "Harkat gestiona la operación comercial interna. Finanzas de plataforma es un área privada, no visible para colaboradores o empresas sin autorización."},
  {q: "¿Cómo se conectan Academia, Prisma y Analytics?", a: "Academia desarrolla habilidades por puesto, Prisma practica decisiones y consecuencias simuladas, Skills Intelligence registra evidencias y Analytics permite seguimiento autorizado."},
  {q: "¿Qué cambia entre una cuenta individual y un equipo?", a: "Individualmente eliges tu ruta y revisas tu aprendizaje. En equipos, integrantes y responsables trabajan dentro de los permisos de su organización. El acceso depende del plan y las funciones habilitadas."},
  {q: "¿Dónde veo lo nuevo y lo que aún está en desarrollo?", a: "Novedades reúne las mejoras publicadas y En evolución identifica las funciones que aún necesitan activación o validación. Un temario consultable o una muestra visual no habilitan por sí mismos compras ni certificaciones."},
  {
    q: "¿Necesito experiencia previa?",
    a: "No. Puedes comenzar con cualquiera de los programas publicados por puesto, como Customer Success, Soporte u Onboarding. Programación e integraciones son una ruta técnica opcional.",
  },
  {
    q: "¿Qué incluye el plan Free?",
    a: "El plan Free permite acceder al Nivel 1 y a sus actividades dentro de los límites publicados en la plataforma. Los niveles posteriores requieren un plan compatible.",
  },
  {
    q: "¿Los módulos en preparación se pueden contratar?",
    a: "No. Los módulos en preparación no se cobran como productos disponibles. Algunos complementos permiten registrar interés sin generar cargos; no hay fechas garantizadas.",
  },
  {
    q: "¿Los idiomas tienen el mismo nivel de revisión?",
    a: "Español es el idioma principal e inglés es la opción secundaria. El selector público ofrece estos dos idiomas.",
  },
  {
    q: "¿Las horas del programa son horas de video?",
    a: "No. Las horas son una estimación de ruta e incluyen lectura, práctica, ejercicios, evaluaciones, proyectos y trabajo independiente.",
  },
  {
    q: "¿Cómo se desbloquean los niveles?",
    a: "El avance depende de los requisitos de cada ruta y plan. Debes completar las actividades y las evaluaciones aplicables; algunos niveles también requieren un proyecto integrador revisado.",
  },
  {
    q: "¿Obtengo un certificado?",
    a: "Los certificados y exámenes están incluidos en los planes, dentro de sus límites y requisitos académicos. No cobramos un cargo separado por emitir el certificado.",
  },
  {
    q: "¿Pueden usar Garciloga personas menores de edad?",
    a: "Sí. Cuando corresponda deben contar con autorización y supervisión de su madre, padre o tutor legal. Las compras deben realizarse con autorización del adulto responsable y del titular del método de pago.",
  },
  {
    q: "¿Cómo funcionan las suscripciones?",
    a: "Los planes de pago se gestionan con Stripe y se cobran de forma recurrente según el precio mostrado antes de contratar. Las suscripciones pueden administrarse desde el portal de facturación cuando exista una suscripción activa.",
  },
  {
    q: "¿Hay reembolsos?",
    a: "No hay reembolsos automáticos. Se revisan errores de cobro, cargos duplicados y los casos en que la legislación aplicable exija una devolución. Consulta la política de cancelaciones y reembolsos.",
  },
  {
    q: "¿El Tutor IA está incluido?",
    a: "Nara ofrece orientación de soporte sobre contenido verificado. Consulta el estado de otras capacidades de acompañamiento en Próximamente.",
  },
  {
    q: "¿La aplicación Android ya está en una tienda?",
    a: "Consulta /descargas para elegir la versión web instalable o la APK beta Android indicada con su versión y firma. Google Play y App Store requieren una publicación independiente.",
  },
  {
    q: "¿Dónde puedo pedir soporte o ejercer derechos de privacidad?",
    a: "Puedes usar la página de contacto o escribir al correo publicado en Garciloga. Desde tu perfil también puedes descargar una copia de tus datos de cuenta y aprendizaje.",
  },
];

export default async function FAQPage() {
  const {data:{user}}=await getServerUser();
  return (
    <div className="public-site"><PublicHeader authenticated={Boolean(user)}/><LocalizedContent><main className="wrap gds-page">
      <header className="gds-block gds-page-intro public-section gds-intro-row">
        <div>
          <span className="pill">FAQ</span>
          <h1>Preguntas frecuentes</h1>
          <p>Respuestas rápidas sobre acceso, aprendizaje, suscripciones, privacidad y certificación.</p>
        </div>
        <PublicLink className="btn secondary" href="/">Inicio</PublicLink>
      </header>

      <section className="gds-block public-section public-faq" aria-label="Preguntas frecuentes">
        {faqs.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>

      <section className="gds-block public-section card"><h2>¿Administras un equipo?</h2><p>Consulta el tutorial ilustrado de asignación, las competencias y los cambios previstos.</p><PublicLink className="btn" href="/guides/companies">Guía para empresas</PublicLink></section>

      <div className="gds-block public-actions">
        <PublicLink className="btn accent" href="/login">Empezar gratis</PublicLink>
        <PublicLink className="btn secondary" href="/pricing">Ver planes</PublicLink>
        <PublicLink className="btn secondary" href="/contact">Contacto</PublicLink>
      </div>
    </main></LocalizedContent><PublicFooter/></div>
  );
}


