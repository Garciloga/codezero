/**
 * Garciloga Mobile: capability contract for PR #220.
 * Planned capabilities are intentionally not represented as functioning integrations.
 */
export type MobileCapabilityState = "local" | "existing" | "blocked";
export type MobileCapability = {
  id: string;
  title: string;
  area: "aprendizaje" | "evidencias" | "dispositivo" | "seguridad";
  state: MobileCapabilityState;
  detail: string;
  gate?: string;
};

export const MOBILE_CAPABILITIES: readonly MobileCapability[] = [
  {id:"m1",title:"Acceso biométrico",area:"seguridad",state:"local",detail:"Bloqueo opcional al regresar, mediante BiometricPrompt Android y LocalAuthentication iOS; no sustituye Auth.",gate:"Compilación y QA de iPhone, prueba física de Android y ciclo de bloqueo/cancelación"},
  {id:"m2",title:"Notificaciones push",area:"dispositivo",state:"blocked",detail:"Bandeja privada de avisos con actualización manual y consulta opt-in al regresar a la app; push remoto todavía no disponible.",gate:"FCM/APNs, consentimiento, gestión de tokens y envío autorizado en servidor"},
  {id:"m3",title:"Cámara de evidencias",area:"evidencias",state:"local",detail:"Captura y envío de fotos a tickets privados de soporte mediante el backend existente, más vista previa local. No acredita prácticas.",gate:"Entrega académica formal con rúbrica/autorización permanece pendiente"},
  {id:"m4",title:"Escáner QR",area:"evidencias",state:"local",detail:"Lectura desde imágenes y cámara en vivo cuando BarcodeDetector y permisos están disponibles; los enlaces no se abren.",gate:"QA en Android/iOS y verificación de QR firmado en servidor todavía pendientes"},
  {id:"m5",title:"Microlecciones Pocket Coach",area:"aprendizaje",state:"local",detail:"Tarjetas de estudio de 3 minutos y repaso por objetivo, sin notas ni certificación."},
  {id:"m6",title:"Compartir nativo",area:"dispositivo",state:"local",detail:"Android ACTION_SEND e iOS UIActivityViewController desde toque explícito; Web Share como alternativa. Solo URL pública.",gate:"Validar presentación y retorno de hoja de compartir en Android/iPhone físicos"},
  {id:"m7",title:"Widget de inicio",area:"dispositivo",state:"local",detail:"Widget de lanzamiento con reto público diario rotativo en Android/iOS; no muestra identidad ni progreso privado. Android requiere recompilación y iOS Xcode.",gate:"Widget de progreso seguro, compilación Xcode y QA físico Android/iOS pendientes"},
  {id:"m8",title:"Recordatorios de estudio",area:"dispositivo",state:"local",detail:"Exportación ICS y programación nativa de notificación local bajo autorización en Android/iOS.",gate:"Pruebas en dispositivos reales, permisos, zonas horarias y reinicio"},
  {id:"m9",title:"Notas de voz",area:"evidencias",state:"local",detail:"Android concede audio únicamente desde /mobile tras permiso del sistema; iOS declara uso y requiere QA. Sin carga al servidor.",gate:"QA físico de permiso, denegación, grabación, pausa y exportación de audio"},
  {id:"m10",title:"Learning Continuity offline",area:"aprendizaje",state:"local",detail:"Microlecciones públicas nativas sin conexión y apuntes opt-in cifrados por cuenta en el navegador, vigencia 7 días. No acredita ni sincroniza.",gate:"Caché autorizada de cursos, sincronización de progreso idempotente y apertura de apuntes tras reiniciar la app completamente offline"},
  {id:"m11",title:"Respuesta háptica",area:"dispositivo",state:"local",detail:"Vibración y acción háptica nativa voluntaria en Android/iOS desde el Centro móvil, además del dock donde exista soporte.",gate:"QA de retroalimentación táctil en teléfonos físicos"},
  {id:"m12",title:"Simulación con cámara",area:"evidencias",state:"local",detail:"Grabación video-only desde la cámara por 60 s y máximo 25 MB, revisión y descarga local; sin análisis biométrico ni cargas.",gate:"Validación de permisos de cámara en teléfonos y, si se aprueba, integración con flujo empresarial de evidencias"}
] as const;
