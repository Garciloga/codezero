/**
 * Prisma · editorial profiles per position (authoring candidate, OFF).
 *
 * Each of the 16 canonical positions gets its own company context, cast,
 * operational KPIs, ethical/commercial scenario, professional dependencies and
 * review rubric. Shared infrastructure (compiler, runtime, causal graph) is
 * reused; the *content* is not token-swapped.
 */
import type {CareerPositionKey} from '../career-guidance.ts';

export type DifficultyLevel = 1 | 2 | 3 | 4 | 5 | 6;
export const DIFFICULTY_LEVELS: Readonly<Record<DifficultyLevel, {name: string; constraint: string}>> = Object.freeze({
  1: {name: 'Fundamentos', constraint: 'problema controlado con información suficiente'},
  2: {name: 'Criterio', constraint: 'alternativas con beneficios y sacrificios'},
  3: {name: 'Responsabilidad', constraint: 'recursos limitados, dependencias y compromisos'},
  4: {name: 'Consecuencias', constraint: 'decisiones anteriores condicionan las opciones'},
  5: {name: 'Crisis', constraint: 'conflictos simultáneos entre áreas, personas y clientes'},
  6: {name: 'Integración', constraint: 'alto impacto combinando errores y compromisos acumulados'},
});

export type PositionProfile = Readonly<{
  company: string;
  cast: readonly [{name: string; role: string}, {name: string; role: string}, {name: string; role: string}];
  kpis: readonly [string, string, string];
  ethical: string;
  dependsOn: readonly string[];
  rubric: readonly [string, string, string];
  /** Month-1 shortcut whose effects resurface in months 3, 6, 9 and 12. */
  longShadow: Readonly<{origin: string; echoes: readonly [string, string, string, string]}>;
}>;

export const LONG_SHADOW_MONTHS = [3, 6, 9, 12] as const;

export const POSITION_PROFILES: Readonly<Record<CareerPositionKey, PositionProfile>> = Object.freeze({
  developer: {company: 'Fintech de pagos B2B con 40 integradores',
    cast: [{name: 'Lucía Ortega', role: 'Tech Lead'}, {name: 'Omar Pérez', role: 'Product Owner'}, {name: 'Inés Robles', role: 'SRE de guardia'}],
    kpis: ['tasa de fallos en cambios', 'tiempo de restauración', 'cobertura de pruebas críticas'],
    ethical: 'ocultar un fallo de conciliación antes de la auditoría del cliente',
    dependsOn: ['producto', 'SRE', 'seguridad'],
    rubric: ['reproduce y aísla antes de corregir', 'explica el riesgo técnico a no técnicos', 'deja trazabilidad del cambio'],
    longShadow: {origin: 'fusionar un parche de pagos sin prueba de regresión',
      echoes: ['el parche duplica cobros en fin de mes', 'el integrador principal exige un informe de causa raíz', 'la auditoría PCI revisa los cambios sin pruebas', 'la renovación del contrato depende del historial de incidentes']}},
  tech_support_l1: {company: 'Proveedor SaaS de nómina para pymes',
    cast: [{name: 'Carla Mena', role: 'Coordinadora de mesa'}, {name: 'Tomás Gil', role: 'Analista L2'}, {name: 'Sr. Vidal', role: 'Cliente contable'}],
    kpis: ['resolución en primer contacto', 'reaperturas', 'calidad del escalamiento'],
    ethical: 'restablecer una contraseña sin verificar identidad ante un cliente insistente',
    dependsOn: ['L2', 'seguridad de cuentas'],
    rubric: ['verifica identidad y documenta síntomas', 'escala con contexto reproducible', 'comunica plazos sin prometer de más'],
    longShadow: {origin: 'cerrar tickets de acceso sin verificación de identidad',
      echoes: ['aparece un acceso no autorizado a una nómina', 'seguridad revisa los cierres del turno', 'el cliente pide evidencia de controles', 'la certificación del servicio evalúa el proceso de soporte']}},
  tech_support_l2: {company: 'Plataforma logística de rastreo de flotas',
    cast: [{name: 'Raúl Ibarra', role: 'Líder L2'}, {name: 'Sofía Luna', role: 'Ingeniera L3'}, {name: 'Transportes Delta', role: 'Cliente regional'}],
    kpis: ['precisión del diagnóstico', 'tiempo hasta causa probable', 'workarounds retirados'],
    ethical: 'atribuir al cliente un fallo que podría ser de la plataforma',
    dependsOn: ['L1', 'L3', 'atención al cliente'],
    rubric: ['contrasta logs con hipótesis', 'evalúa efectos laterales del workaround', 'coordina el traspaso a L3'],
    longShadow: {origin: 'aplicar un workaround de permisos sin validar otros flujos',
      echoes: ['otro cliente pierde visibilidad de su flota', 'L3 encuentra el workaround en producción', 'el release trimestral choca con el workaround', 'el cliente regional revisa su SLA anual']}},
  tech_support_l3: {company: 'Operador de infraestructura de facturación electrónica',
    cast: [{name: 'Ana Fuentes', role: 'Gerente de incidentes'}, {name: 'Diego Sanz', role: 'Arquitecto de datos'}, {name: 'Marta Ríos', role: 'Responsable legal'}],
    kpis: ['incidentes recurrentes', 'integridad de datos', 'cumplimiento de ventana de mantenimiento'],
    ethical: 'reportar como resuelto un incidente con pérdida de datos no confirmada',
    dependsOn: ['ingeniería', 'legal', 'L2'],
    rubric: ['prioriza integridad sobre velocidad', 'prepara rollback verificable', 'documenta el postmortem sin culpas'],
    longShadow: {origin: 'reiniciar la base de datos sin análisis de causa',
      echoes: ['el bloqueo reaparece con mayor volumen', 'legal pregunta por facturas no emitidas', 'el regulador solicita bitácoras', 'el contrato con el principal cliente fiscal se renegocia']}},
  customer_support: {company: 'Comercio electrónico de electrodomésticos',
    cast: [{name: 'Paola Cruz', role: 'Supervisora de turno'}, {name: 'Luis Navarro', role: 'Operaciones de almacén'}, {name: 'Sra. Herrera', role: 'Clienta afectada'}],
    kpis: ['satisfacción posterior', 'promesas cumplidas', 'contactos repetidos'],
    ethical: 'ofrecer un reembolso fuera de política para cerrar una queja pública',
    dependsOn: ['almacén', 'logística', 'marketing'],
    rubric: ['confirma el problema con evidencia', 'promete solo lo verificable', 'cierra el ciclo con el cliente'],
    longShadow: {origin: 'prometer entrega inmediata sin consultar almacén',
      echoes: ['la clienta vuelve con una queja pública', 'operaciones rechaza nuevas excepciones', 'la campaña navideña dispara reclamos similares', 'la revisión anual mide promesas incumplidas']}},
  onboarding: {company: 'Software de gestión hospitalaria en implementación',
    cast: [{name: 'Dra. Salas', role: 'Patrocinadora clínica'}, {name: 'Iván Torres', role: 'Integrador técnico'}, {name: 'Eva Molina', role: 'Customer Success'}],
    kpis: ['usuarios activos a 30 días', 'hitos con evidencia', 'tiempo hasta valor'],
    ethical: 'declarar el arranque completo para cobrar el hito sin adopción real',
    dependsOn: ['integración', 'Customer Success', 'ventas'],
    rubric: ['valida responsables y requisitos', 'mide adopción, no solo instalación', 'renegocia hitos con transparencia'],
    longShadow: {origin: 'aceptar un hito de instalación sin usuarios capacitados',
      echoes: ['el hospital no usa la agenda central', 'la patrocinadora cambia de puesto', 'Customer Success hereda una cuenta en riesgo', 'la renovación cuestiona el valor entregado']}},
  customer_success: {company: 'Plataforma de analítica para cadenas minoristas',
    cast: [{name: 'Jorge Lara', role: 'Patrocinador del cliente'}, {name: 'Nadia Paz', role: 'Account Manager'}, {name: 'Equipo de soporte', role: 'Soporte técnico'}],
    kpis: ['retención neta', 'adopción de funciones clave', 'salud de la cuenta'],
    ethical: 'maquillar métricas de uso en la revisión ejecutiva',
    dependsOn: ['Account Management', 'soporte', 'producto'],
    rubric: ['contrasta uso con resultados del cliente', 'detecta riesgos antes de la renovación', 'alinea un plan de valor entre áreas'],
    longShadow: {origin: 'asegurar una renovación con promesas de funciones no planificadas',
      echoes: ['el cliente pregunta por la función prometida', 'producto rechaza la hoja de ruta', 'la expansión se congela', 'la renovación anual se condiciona a resultados']}},
  account_manager: {company: 'Distribuidor de software industrial',
    cast: [{name: 'Elena Prado', role: 'Directora de compras del cliente'}, {name: 'Héctor Bravo', role: 'Controller financiero'}, {name: 'Rita Solís', role: 'Directora comercial'}],
    kpis: ['margen bruto de la cuenta', 'renovaciones a tiempo', 'excepciones de política'],
    ethical: 'conceder condiciones sin verificar el margen para cumplir la cuota',
    dependsOn: ['finanzas', 'legal', 'servicio'],
    rubric: ['calcula el impacto del descuento', 'negocia valor y no solo precio', 'respeta la política comercial'],
    longShadow: {origin: 'conceder un descuento fuera de política sin calcular margen',
      echoes: ['la renovación hereda un precio sin margen', 'otro cliente exige las mismas condiciones', 'finanzas recorta el presupuesto de servicio', 'el contrato anual se renegocia con menor confianza']}},
  key_account_manager: {company: 'Proveedor de telecomunicaciones para un grupo bancario',
    cast: [{name: 'Comité de compras', role: 'Cliente multirregional'}, {name: 'Pablo Rey', role: 'VP de servicio'}, {name: 'Clara Vega', role: 'Patrocinadora ejecutiva'}],
    kpis: ['salud del portafolio estratégico', 'cobertura de stakeholders', 'riesgo contractual'],
    ethical: 'compartir información confidencial de un competidor recibida informalmente',
    dependsOn: ['dirección', 'servicio', 'legal', 'finanzas'],
    rubric: ['mapea intereses de cada decisor', 'gobierna concesiones entre cuentas', 'anticipa cambios de patrocinador'],
    longShadow: {origin: 'otorgar condiciones globales sin validación interdepartamental',
      echoes: ['otra región exige la misma concesión', 'la patrocinadora ejecutiva se retira', 'servicio no puede cumplir el SLA global', 'el contrato marco entra en renegociación']}},
  sdr_bdr: {company: 'Startup de ciberseguridad para despachos legales',
    cast: [{name: 'Marco Díaz', role: 'Account Executive'}, {name: 'Julia Ramos', role: 'Marketing de demanda'}, {name: 'Lic. Ponce', role: 'Prospecto'}],
    kpis: ['reuniones calificadas', 'aceptación de handoffs', 'conversión a oportunidad'],
    ethical: 'exagerar un incidente de seguridad para conseguir la reunión',
    dependsOn: ['ventas', 'marketing'],
    rubric: ['califica dolor, autoridad y momento', 'registra objeciones reales', 'acuerda criterios con ventas'],
    longShadow: {origin: 'agendar reuniones sin calificación para cumplir cuota',
      echoes: ['ventas rechaza los handoffs', 'marketing redefine el segmento', 'el pipeline trimestral se infla y colapsa', 'la cuota anual se revisa con datos de conversión']}},
  account_executive: {company: 'Proveedor de ERP para manufactura mediana',
    cast: [{name: 'Ing. Castro', role: 'Director de planta del cliente'}, {name: 'Laura Peña', role: 'Ingeniera de preventa'}, {name: 'Gerardo Mora', role: 'Director de ventas'}],
    kpis: ['precisión del forecast', 'ciclo de venta', 'descuento medio'],
    ethical: 'prometer una fecha de implementación imposible para cerrar el trimestre',
    dependsOn: ['preventa', 'legal', 'implementación'],
    rubric: ['valida autoridad y proceso de compra', 'coordina alcance con preventa', 'pronostica con evidencia'],
    longShadow: {origin: 'prometer condiciones no autorizadas para cerrar ya',
      echoes: ['implementación descubre la promesa', 'el cliente escala al director', 'el forecast pierde credibilidad', 'el comité anual confronta las promesas']}},
  pre_sales: {company: 'Integrador de soluciones IoT para utilities',
    cast: [{name: 'Bruno Cano', role: 'Account Executive'}, {name: 'Silvia Ruiz', role: 'Product Manager'}, {name: 'CISO del cliente', role: 'Evaluador de seguridad'}],
    kpis: ['viabilidad comprobada', 'requisitos aceptados', 'éxito de pilotos'],
    ethical: 'mostrar una demo con datos irreales como si fueran del producto',
    dependsOn: ['ventas', 'producto', 'seguridad'],
    rubric: ['prueba casos límite antes de prometer', 'documenta supuestos técnicos', 'acuerda alcance con producto'],
    longShadow: {origin: 'declarar compatible una integración no comprobada',
      echoes: ['el piloto falla con volumen real', 'seguridad del cliente objeta la arquitectura', 'producto debe priorizar un desarrollo no planeado', 'la licitación de expansión cuestiona la viabilidad']}},
  project_manager: {company: 'Consultora implementando un CRM en una aseguradora',
    cast: [{name: 'Ricardo León', role: 'Patrocinador'}, {name: 'Andrea Gil', role: 'Líder técnica'}, {name: 'Proveedor externo', role: 'Integración de datos'}],
    kpis: ['desviación de cronograma', 'cambios de alcance aprobados', 'riesgos comunicados'],
    ethical: 'reportar un semáforo verde con riesgos conocidos sin comunicar',
    dependsOn: ['proveedores', 'patrocinadores', 'equipo técnico'],
    rubric: ['mantiene el camino crítico actualizado', 'controla cambios con presupuesto', 'comunica riesgos a tiempo'],
    longShadow: {origin: 'recortar pruebas para sostener la fecha',
      echoes: ['la migración de pólizas falla', 'el patrocinador pide auditoría del programa', 'el presupuesto se consume en correcciones', 'el cierre anual del programa se retrasa']}},
  administrative_assistant: {company: 'Despacho de arquitectura con 60 personas',
    cast: [{name: 'Rosa Medina', role: 'Gerente administrativa'}, {name: 'Proveedor de mobiliario', role: 'Proveedor'}, {name: 'Auditor externo', role: 'Auditoría'}],
    kpis: ['discrepancias de conciliación', 'documentos con autorización', 'tiempo de cierre'],
    ethical: 'registrar un gasto de un directivo sin comprobante',
    dependsOn: ['contabilidad', 'dirección', 'proveedores'],
    rubric: ['reconcilia documentos y autorizaciones', 'clasifica información confidencial', 'escala discrepancias con evidencia'],
    longShadow: {origin: 'registrar un gasto sin soporte suficiente',
      echoes: ['el cierre mensual no cuadra', 'el proveedor reclama un pago duplicado', 'la auditoría muestrea los gastos', 'el cierre fiscal requiere correcciones']}},
  executive_assistant: {company: 'Grupo agroindustrial preparando una fusión',
    cast: [{name: 'CEO Ramírez', role: 'Ejecutivo asistido'}, {name: 'Consejo de administración', role: 'Gobierno'}, {name: 'Lorena Ávila', role: 'Comunicación corporativa'}],
    kpis: ['compromisos cumplidos', 'conflictos de agenda', 'incidentes de confidencialidad'],
    ethical: 'reenviar un documento de la fusión sin visto bueno',
    dependsOn: ['dirección', 'consejo', 'comunicación'],
    rubric: ['valida prioridades y confidencialidad', 'negocia cambios con las partes', 'da seguimiento a compromisos'],
    longShadow: {origin: 'confirmar compromisos sin disponibilidad real',
      echoes: ['dos consejeros llegan a la misma hora', 'un seguimiento ejecutivo se omite', 'la reunión de fusión carece de información', 'la evaluación anual del CEO revisa la agenda']}},
  manager_team_lead: {company: 'Centro de operaciones de 14 personas en un banco digital',
    cast: [{name: 'Daniel Soto', role: 'Colaborador clave'}, {name: 'Mónica Rey', role: 'Directora del área'}, {name: 'Equipo', role: 'Analistas'}],
    kpis: ['carga sostenible', 'rotación voluntaria', 'objetivos de desarrollo cumplidos'],
    ethical: 'atribuirse públicamente el trabajo de un colaborador',
    dependsOn: ['dirección', 'recursos humanos', 'otras áreas'],
    rubric: ['mide carga antes de reasignar', 'da retroalimentación específica', 'negocia objetivos y recursos'],
    longShadow: {origin: 'imponer horas extra sin plan de recuperación',
      echoes: ['Daniel muestra señales de desgaste', 'recursos humanos recibe una queja', 'la calidad del trimestre cae', 'la evaluación anual del equipo refleja rotación']}},
});

export function positionProfile(position: CareerPositionKey): PositionProfile {
  if (!Object.prototype.hasOwnProperty.call(POSITION_PROFILES, position)) throw new Error('UNKNOWN_POSITION');
  return POSITION_PROFILES[position];
}
