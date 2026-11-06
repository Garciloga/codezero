import LocalizedContent from './localization/server';
import Link from 'next/link';
import './public-development-showcase.css';

const positions = [
  ['customer_support', 'Customer Support', 'Resuelve con claridad', 'Prioriza tickets, comunica avances y escala con evidencia.'],
  ['tech_support_l3', 'Tech Support L3', 'Investiga con método', 'Diagnostica incidentes y documenta hallazgos reproducibles.'],
  ['customer_success', 'Customer Success', 'Acompaña el valor', 'Trabaja adopción, riesgos y conversaciones de renovación.'],
  ['onboarding', 'Onboarding', 'Convierte el inicio en avance', 'Coordina implementaciones, responsables e hitos.'],
  ['account_manager', 'Account Manager', 'Desarrolla relaciones', 'Organiza tu cartera, negocia y prepara planes de cuenta.'],
  ['key_account_manager', 'Key Account Manager', 'Piensa en cuentas estratégicas', 'Conecta decisores, prioridades y oportunidades.'],
  ['product_specialist', 'Product Specialist', 'Conecta producto y necesidad', 'Descubre problemas y presenta soluciones con contexto.'],
  ['project_manager', 'Project Manager', 'Lleva proyectos a término', 'Gestiona alcance, riesgos, tiempos y entregables.'],
  ['manager_team_lead', 'Managers y Team Leads', 'Haz crecer a tu equipo', 'Practica delegación, feedback y desarrollo de personas.'],
] as const;

const stages = [
  {title:'Un ticket revela un problema de cuenta', skill:'Diagnóstico y escucha', selected:'Confirmar alcance y escuchar al cliente', effect:'Detecta que el problema afecta la adopción, además de la operación.', alternative:'Cerrar con una respuesta genérica', risk:'El caso se repite; necesita recuperar contexto y confianza.'},
  {title:'La incidencia exige coordinación', skill:'Comunicación y escalación', selected:'Documentar evidencia y acordar la siguiente actualización', effect:'El equipo recibe contexto útil y el cliente conoce el siguiente paso.', alternative:'Prometer una fecha sin confirmarla', risk:'La expectativa queda sin respaldo; debe corregir el compromiso.'},
  {title:'Resolver también significa acompañar', skill:'Orientación al cliente', selected:'Validar la solución y comprobar su adopción', effect:'La conversación pasa del síntoma al objetivo de la cuenta.', alternative:'Dar por resuelto sin seguimiento', risk:'Puede quedar una barrera de uso que exige volver a investigar.'},
  {title:'Aparece una necesidad de crecimiento', skill:'Descubrimiento comercial', selected:'Preguntar por objetivos antes de ofrecer una ampliación', effect:'Identifica una oportunidad y prepara un plan de cuenta razonado.', alternative:'Ofrecer más licencias sin diagnóstico', risk:'La propuesta pierde relevancia; necesita revisar necesidad y valor.'},
  {title:'La cuenta tiene prioridades en conflicto', skill:'Negociación y criterio', selected:'Comparar alcance, valor y compromisos con los responsables', effect:'Construye una propuesta que explica beneficios y límites.', alternative:'Aceptar todo sin validar capacidad', risk:'Genera compromisos difíciles de cumplir; debe renegociar alcance.'},
  {title:'Cierra el caso y presenta su evolución', skill:'Síntesis y evidencia', selected:'Entregar el plan, justificar decisiones y registrar aprendizajes', effect:'Reúne evidencias para conversar sobre una ruta hacia Account Manager.', alternative:'Entregar solo el resultado final', risk:'Falta el razonamiento; requiere completar y revisar sus evidencias.'},
] as const;

export default function PublicDevelopmentShowcase({showPositions = true}: {showPositions?: boolean}) {
  return <LocalizedContent><div className="development-showcase">
    {showPositions && <section className="public-section" aria-label="Formación y beneficios por puesto">
      <p className="public-eyebrow">Nueve puestos · Habilidades que se practican</p>
      <h2>Fórmate para las decisiones de tu trabajo.</h2>
      <p>Elige tu puesto actual o explora tu siguiente paso. Conecta conocimientos, casos, proyectos y evidencias en una ruta de desarrollo profesional.</p>
      <div className="development-positions gds-carousel">{positions.map(([key,title,benefit,description])=><Link prefetch={false} href={'/programas/'+key} className="development-position" key={key}>
        <span>{title}</span><h3>{benefit}</h3><p>{description}</p><strong>Explorar el programa <span aria-hidden="true">↗</span></strong>
      </Link>)}</div>
    </section>}

    <section id="ejemplos-desarrollo" className="public-section development-perspectives" aria-labelledby="development-perspectives-title">
      <span className="pill">Ejemplo ilustrativo · Datos ficticios</span>
      <h2 id="development-perspectives-title">Tu avance se entiende mejor cuando puedes verlo.</h2>
      <p>Así puede representarse el aprendizaje desde tres perspectivas. Abre cada vista para explorar el ejemplo; la información real y las herramientas disponibles dependen del plan, la activación y los permisos.</p>
      <div className="development-views">
        <details className="development-view" open>
          <summary>01 · Persona <span>Mi progreso y mis decisiones</span></summary>
          <div className="development-view-body">
            <p className="public-eyebrow">Alex · Customer Support</p><h3>Tu siguiente paso tiene una historia.</h3>
            <div className="development-stats"><div><strong>80%</strong><span>Ruta de aprendizaje</span></div><div><strong>6 / 6</strong><span>Casos del ejemplo</span></div><div><strong>4</strong><span>Evidencias revisadas</span></div></div>
            <label className="development-progress">Avance ilustrativo de Alex <progress max="100" value="80">80%</progress></label>
            <p>Reconoce qué completaste, qué decisiones tomaste, sus consecuencias simuladas y qué necesitas reforzar.</p>
            <div className="development-insight"><strong>Fortaleza observada en el ejemplo: descubrimiento de necesidades.</strong><p>Su razonamiento abre una conversación sobre Account Manager. Siguiente paso: reforzar negociación y completar el proyecto de cuenta.</p></div>
            <p>Portafolio, resultados y certificados obtenidos reúnen evidencia de la ruta. El 80% de avance no concede una certificación automática.</p>
          </div>
        </details>
        <details className="development-view">
          <summary>02 · Team Leader <span>A quién acompañar y cómo</span></summary>
          <div className="development-view-body">
            <p className="public-eyebrow">Equipo de atención · Semana 3</p><h3>Más contexto para una mejor conversación.</h3>
            <div className="development-stats"><div><strong>68%</strong><span>Avance medio ilustrativo</span></div><div><strong>2</strong><span>Personas con refuerzo</span></div><div><strong>3</strong><span>Evidencias por revisar</span></div></div>
            <ul className="development-people"><li><strong>Alex · 80%</strong><span>Fortaleza: descubrimiento · Reforzar negociación</span></li><li><strong>Mar · 65%</strong><span>Fortaleza: comunicación · Reforzar escalaciones</span></li><li><strong>Dani · 59%</strong><span>Fortaleza: diagnóstico · Reforzar documentación</span></li></ul>
            <div className="development-insight"><strong>Una acción concreta</strong><p>Preparar feedback y un refuerzo sobre escalaciones; revisar las evidencias pendientes en la siguiente conversación de desarrollo.</p></div>
            <p>El líder consulta personas bajo su responsabilidad. El detalle de decisiones requiere autorización; no se publica entre compañeros por defecto.</p>
          </div>
        </details>
        <details className="development-view">
          <summary>03 · Administración empresarial <span>Desarrollo por equipos y competencias</span></summary>
          <div className="development-view-body">
            <p className="public-eyebrow">Empresa Faro · Resumen ilustrativo</p><h3>Una perspectiva para priorizar el desarrollo.</h3>
            <div className="development-stats"><div><strong>24</strong><span>Personas en formación</span></div><div><strong>3</strong><span>Equipos</span></div><div><strong>72%</strong><span>Avance medio ilustrativo</span></div></div>
            <ul className="development-people"><li><strong>Atención · 68%</strong><span>Prioridad: escalación y documentación</span></li><li><strong>Cuentas · 76%</strong><span>Prioridad: negociación con evidencia</span></li><li><strong>Implementación · 72%</strong><span>Prioridad: gestión de riesgos</span></li></ul>
            <div className="development-insight"><strong>De los indicadores a una prioridad</strong><p>Comparar avances, competencias y evidencias para orientar planes de formación, acompañamiento y conversaciones de movilidad interna.</p></div>
            <p>La vista empresarial respeta el alcance de cada organización. Estos indicadores describen aprendizaje; no sustituyen una evaluación de desempeño laboral.</p>
          </div>
        </details>
      </div>
    </section>

    <section id="arbol-decisiones-ejemplo" className="public-section development-tree" aria-labelledby="development-tree-title">
      <div className="development-tree-heading"><span className="pill">Garciloga Prisma · Caso ficticio completo</span><h2 id="development-tree-title">Una decisión abre caminos. Tu recorrido cuenta la historia.</h2><p>De Customer Support hacia Account Manager: explora las seis etapas de este caso completo. Cada bifurcación muestra una elección, una alternativa y sus consecuencias simuladas.</p></div>
      <div className="development-tree-legend"><span>● Recorrido elegido</span><span>○ Alternativa para comparar</span><span>6 de 6 etapas del ejemplo</span></div>
      <ol className="development-tree-stages">{stages.map((stage,index)=><li className="development-stage" key={stage.title}>
        <div className="development-stage-heading"><span aria-hidden="true">{String(index+1).padStart(2,'0')}</span><div><small>{stage.skill}</small><h3>{stage.title}</h3></div></div>
        <div className="development-fork">
          <details className="development-branch chosen" open={index===0 || index===5}><summary><small>● Elección del recorrido</small>{stage.selected}</summary><p><strong>Consecuencia simulada:</strong> {stage.effect}</p></details>
          <details className="development-branch alternative"><summary><small>○ Otro camino posible</small>{stage.alternative}</summary><p><strong>Consecuencia y refuerzo:</strong> {stage.risk}</p></details>
        </div>
      </li>)}</ol>
      <div className="development-tree-outcome"><span className="pill">Resultado del caso ilustrativo</span><h3>De resolver una incidencia a comprender una cuenta.</h3><p>El recorrido muestra escucha, diagnóstico, coordinación y criterio comercial. Las evidencias permiten explorar una nueva ruta, con negociación como habilidad a reforzar.</p><p>Este es el árbol completo de un caso de seis etapas, no el catálogo completo de Prisma. Los resultados son ficticios y no garantizan ascensos, empleo ni resultados comerciales.</p><Link prefetch={false} className="btn accent" href="/login?modo=registro">Empezar mi propia ruta</Link></div>
    </section>
  </div></LocalizedContent>;
}
