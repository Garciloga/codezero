// Stable product-area identifiers for support intake; unavailable future modules are not advertised.
export const SUPPORT_MODULES = Object.freeze([
  { id: "account", label: "Cuenta, registro y acceso" },
  { id: "dashboard", label: "Mi Garciloga / panel principal" },
  { id: "diagnostic", label: "Diagnóstico inicial" },
  { id: "programs", label: "Programas y rutas por puesto" },
  { id: "learning", label: "Lecciones y progreso" },
  { id: "exercises", label: "Ejercicios y prácticas" },
  { id: "exams", label: "Exámenes y evaluaciones" },
  { id: "projects", label: "Proyectos, rúbricas y revisiones" },
  { id: "competencies", label: "Competencias y desarrollo" },
  { id: "technical", label: "Programación e integraciones" },
  { id: "tutor_ai", label: "Tutor IA" },
  { id: "certificates", label: "Certificados y diplomas" },
  { id: "portfolio", label: "Portafolio y evidencias" },
  { id: "community", label: "Comunidad" },
  { id: "mentoring", label: "Mentorías" },
  { id: "teams", label: "Equipos y compañías" },
  { id: "messages", label: "Mensajes y notificaciones" },
  { id: "billing", label: "Planes, suscripción y facturación" },
  { id: "profile", label: "Perfil, foto y preferencias" },
  { id: "support", label: "Centro de ayuda y soporte" },
  { id: "android", label: "Aplicación Android" },
  { id: "web", label: "Sitio web y navegación" },
  { id: "other", label: "Otro módulo / no estoy seguro" }
]);
export function isSupportModule(value) {
  return typeof value === "string" && SUPPORT_MODULES.some((module) => module.id === value);
}
export function supportModuleLabel(value) {
  return SUPPORT_MODULES.find((module) => module.id === value)?.label ?? "No identificado";
}
