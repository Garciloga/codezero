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
  {id:"m2",title:"Notificaciones push",area:"dispositivo",state:"blocked",detail:"Bandeja privada de avisos y, programado detrás de GARCILOGA_MOBILE_PUSH, registro de tokens por dispositivo con consentimiento por categoría, revocación y envío FCM/APNs con texto genérico (sin datos privados en pantalla bloqueada).",gate:"FCM/APNs: crear proyecto Firebase y llaves (Android) y Apple Developer Program + llave APNs (iOS); QA en teléfonos"},
  {id:"m3",title:"Cámara de evidencias",area:"evidencias",state:"existing",detail:"Captura de fotos para soporte y, detrás de GARCILOGA_MOBILE_EVIDENCE, entrega formal: foto, audio o video adjunto a una entrega propia sin revisión, verificado por bytes, privado y con retención de 12 meses. Adjuntar no aprueba nada.",gate:"Aplicar migración en QA y QA de cámara/subida en teléfonos reales"},
  {id:"m4",title:"Escáner QR",area:"evidencias",state:"local",detail:"Lectura desde imágenes y cámara en vivo cuando BarcodeDetector y permisos están disponibles; los enlaces no se abren.",gate:"QA en Android/iOS y verificación de QR firmado en servidor todavía pendientes"},
  {id:"m5",title:"Microlecciones Pocket Coach",area:"aprendizaje",state:"local",detail:"Tarjetas de estudio de 3 minutos y repaso por objetivo, sin notas ni certificación."},
  {id:"m6",title:"Compartir nativo",area:"dispositivo",state:"local",detail:"Android ACTION_SEND e iOS UIActivityViewController desde toque explícito; Web Share como alternativa. Solo URL pública.",gate:"Validar presentación y retorno de hoja de compartir en Android/iPhone físicos"},
  {id:"m7",title:"Widget de inicio",area:"dispositivo",state:"existing",detail:"Reto público diario y, con opt-in (GARCILOGA_MOBILE_WIDGET), conteos privados (pendientes, vencen esta semana, avisos sin leer) con token propio de 30 días; sin nombre, empresa ni títulos.",gate:"Compilación Android/Xcode, App Group firmado en iOS y QA físico"},
  {id:"m8",title:"Recordatorios de estudio",area:"dispositivo",state:"local",detail:"Exportación ICS y programación nativa de notificación local bajo autorización en Android/iOS.",gate:"Pruebas en dispositivos reales, permisos, zonas horarias y reinicio"},
  {id:"m9",title:"Notas de voz",area:"evidencias",state:"local",detail:"Android concede audio únicamente desde /mobile tras permiso del sistema; iOS declara uso y requiere QA. Sin carga al servidor.",gate:"QA físico de permiso, denegación, grabación, pausa y exportación de audio"},
  {id:"m10",title:"Learning Continuity offline",area:"aprendizaje",state:"existing",detail:"Microlecciones públicas sin conexión, apuntes cifrados por cuenta y, detrás de GARCILOGA_MOBILE_SYNC, práctica pendiente guardada cifrada (AES-GCM, clave no exportable, caduca en 7 días), que se sincroniza al volver la red con idempotencia y prioridad del servidor. Nunca exámenes ni evidencias oficiales.",gate:"QA de cifrado/limpieza entre sesiones, caché autorizada de cursos y apertura completamente offline tras reiniciar la app"},
  {id:"m11",title:"Respuesta háptica",area:"dispositivo",state:"local",detail:"Vibración y acción háptica nativa voluntaria en Android/iOS desde el Centro móvil, además del dock donde exista soporte.",gate:"QA de retroalimentación táctil en teléfonos físicos"},
  {id:"m12",title:"Simulación con cámara",area:"evidencias",state:"existing",detail:"Grabación video-only de 60 s y 25 MB, sin análisis biométrico; el video puede entregarse como evidencia formal de una práctica (M3).",gate:"Validación de permisos de cámara en teléfonos reales"}
] as const;
