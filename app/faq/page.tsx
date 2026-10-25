import LocalizedContent from "../components/localization/server";
import Link from "next/link";
import PublicHeader from "../components/public-header";
import PublicFooter from "../components/public-footer";
import {getServerUser} from "../../lib/supabase-server";
import {translatedMetadata} from "../../lib/localization/metadata";
import {publicMetadata} from "../../lib/public-metadata";
export async function generateMetadata(){return translatedMetadata(publicMetadata("Preguntas frecuentes","Resuelve tus dudas sobre programas, precios, suscripciones, idiomas y privacidad.","/faq"));}

const faqs = [
  {q: "¿Qué es Garciloga y para quién es?", a: "Garciloga es una Workforce Development & Skills Intelligence Suite: formación por puesto y desarrollo de competencias para personas y equipos. El catálogo público reúne Customer Success, Onboarding, Account Manager, Customer Support, Tech Support, Key Account Manager, Product Specialist, Project Manager y Managers y Team Leads."},
  {q: "¿Qué cambia entre una cuenta individual y un equipo?", a: "Individualmente eliges tu ruta y revisas tu aprendizaje. En equipos, integrantes y responsables trabajan dentro de los permisos de su organización. El acceso depende del plan y las funciones habilitadas."},
  {q: "¿Dónde veo lo nuevo y lo que aún está en desarrollo?", a: "Novedades reúne mejoras publicadas. Próximamente explica los programas y herramientas en preparación. Un temario consultable o una muestra visual no habilitan por sí mismos compras ni certificaciones."},
  {
    q: "¿Necesito experiencia previa?",
    a: "No. Puedes comenzar con cualquiera de los programas publicados por puesto, como Customer Success, Soporte u Onboarding. Programación e integraciones son una ruta técnica opcional.",
  },
  {
    q: "¿Qué incluye el plan Free?",
    a: "El plan Free permite acceder al Nivel 1 y a sus actividades dentro de los límites publicados en la plataforma. Los niveles posteriores requieren un plan compatible.",
  },
  {
    q: "¿Los programas de Próximamente se pueden comprar?",
    a: "No. Los programas y módulos futuros están identificados como propuestas o contenido en preparación. No hay listas de espera ni fechas de lanzamiento garantizadas.",
  },
  {
    q: "¿Los idiomas tienen el mismo nivel de revisión?",
    a: "Español es el idioma principal. Inglés, portugués y francés tienen estado beta y algunas secciones pueden necesitar revisión o mostrar contenido en español.",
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
    a: "El Tutor IA no está disponible actualmente.",
  },
  {
    q: "¿La aplicación Android ya está en una tienda?",
    a: "La APK Android 1.2.0 aprobada está disponible mediante descarga directa en /descargas. Todavía no hay publicación en Google Play ni App Store. La experiencia web puede utilizarse en dispositivos móviles compatibles.",
  },
  {
    q: "¿Dónde puedo pedir soporte o ejercer derechos de privacidad?",
    a: "Puedes usar la página de contacto o escribir al correo publicado en Garciloga. Desde tu perfil también puedes descargar una copia de tus datos de cuenta y aprendizaje.",
  },
];

export default async function FAQPage() {
  const {data:{user}}=await getServerUser();
  return (
    <div className="public-site"><PublicHeader authenticated={Boolean(user)}/><LocalizedContent><main className="wrap">
      <div className="nav">
        <div>
          <span className="pill">FAQ</span>
          <h1>Preguntas frecuentes</h1>
          <p className="muted" style={{maxWidth:760,lineHeight:1.7}}>
            Respuestas rápidas sobre acceso, aprendizaje, suscripciones, privacidad y certificación.
          </p>
        </div>
        <Link className="btn secondary" href="/">Inicio</Link>
      </div>

      <section className="card"><h2>¿Administras un equipo?</h2><p>Consulta el tutorial ilustrado de asignación, las competencias y los cambios previstos.</p><Link className="btn" href="/guides/companies">Guía para empresas</Link></section>

      <div style={{display:"grid",gap:14}}>
        {faqs.map((item) => (
          <section className="card" key={item.q}>
            <h2 style={{marginTop:0,fontSize:22}}>{item.q}</h2>
            <p className="muted" style={{lineHeight:1.7,marginBottom:0}}>{item.a}</p>
          </section>
        ))}
      </div>

      <div style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:20}}>
        <Link className="btn" href="/login">Empezar gratis</Link>
        <Link className="btn secondary" href="/pricing">Ver planes</Link>
        <Link className="btn secondary" href="/contact">Contacto</Link>
      </div>
    </main></LocalizedContent><PublicFooter/></div>
  );
}


