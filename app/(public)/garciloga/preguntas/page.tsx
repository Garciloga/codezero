import type { Metadata } from "next";
import Link from "next/link";
import { publicShowcaseRobots } from "../seo";
import styles from "../showcase.module.css";

export const metadata: Metadata = {
  title: "Preguntas frecuentes | Garciloga",
  description: "Respuestas sobre el recorrido de demostración, los módulos en desarrollo y los planes de aprendizaje publicados de Garciloga.",
  alternates: { canonical: "/garciloga/preguntas" },
  robots: publicShowcaseRobots(),
  openGraph: {
    title: "Preguntas frecuentes · Garciloga",
    description: "Diferencia las demostraciones conceptuales de las funcionalidades disponibles y consulta las opciones de formación.",
    url: "/garciloga/preguntas",
    type: "website"
  }
};

const questions = [
  {
    question: "¿Qué puedo explorar sin crear una cuenta?",
    answer: <>Puedes recorrer <Link href="/garciloga/demo">cuatro tableros ficticios</Link> y una <Link href="/garciloga/recorrido">historia interactiva</Link>. Ninguna de esas pantallas necesita registro.</>
  },
  {
    question: "¿Las cifras, nombres y tickets de la demostración son reales?",
    answer: <>No. Los nombres, personas, cuentas, porcentajes y tickets son ejemplos inventados para explicar el diseño. No se conectan a datos de clientes, empleados ni usuarios.</>
  },
  {
    question: "¿Todos los módulos empresariales están disponibles para contratar?",
    answer: <>No. Recursos Humanos, CRM empresarial y soporte se presentan aquí como conceptos en desarrollo. La formación por puesto tiene experiencias existentes, pero su acceso y disponibilidad dependen de las condiciones del producto publicado.</>
  },
  {
    question: "¿Los planes de aprendizaje son iguales a una licencia empresarial?",
    answer: <>No. La <Link href="/garciloga/planes">comparación de planes</Link> utiliza los datos aprobados del catálogo de aprendizaje. No establece precios ni derechos de uso para los módulos empresariales conceptuales.</>
  },
  {
    question: "¿El recorrido ejecuta acciones entre módulos?",
    answer: <>No. La historia permite navegar entre escenas ilustrativas, pero no crea empleados, oportunidades, evaluaciones, tickets, automatizaciones ni transacciones.</>
  },
  {
    question: "¿Cómo puedo consultar condiciones y privacidad?",
    answer: <>Consulta los <Link href="/terms">términos</Link>, el <Link href="/privacy">aviso de privacidad</Link> y las <Link href="/refunds">condiciones de cancelación y reembolsos</Link> publicadas.</>
  }
] as const;

export default function PublicExperienceFaq() {
  return <main className={styles.main}>
    <section className={styles.pageIntro}>
      <p className={styles.eyebrow}>Información del producto</p>
      <h1>Todo empieza con <em>preguntas claras.</em></h1>
      <p>Esta experiencia está diseñada para explorar el concepto empresarial, sin dar a entender que todos los módulos se encuentran activos o comercialmente disponibles.</p>
    </section>
    <section aria-label="Preguntas frecuentes" className={styles.faqList}>
      {questions.map(({question,answer}) => <details key={question}>
        <summary>{question}</summary>
        <div>{answer}</div>
      </details>)}
    </section>
    <section className={styles.notePanel}>
      <strong>¿Tienes una pregunta distinta?</strong>
      <p>Comunícate directamente para conocer el alcance y la disponibilidad actual del producto.</p>
      <Link href="/garciloga/contacto" className={styles.textLink}>Opciones de contacto <span aria-hidden="true">→</span></Link>
    </section>
  </main>;
}
