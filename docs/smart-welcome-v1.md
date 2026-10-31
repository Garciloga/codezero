# Bienvenida Inteligente · Garciloga V1

## Qué hace
- La primera visita a **Inicio > Mi avance** conserva el recorrido voluntario de cuatro pasos.
- La elección de objetivo (puesto actual, nueva posición o equipo) se guarda **solo en el dispositivo** bajo la clave `garciloga:welcome:v3:<userId>`; no cambia planes, permisos, asignaciones ni preferencias del servidor.
- Al regresar se muestra un resumen breve con **una única acción recomendada** basada en datos del dashboard ya autorizados, con opción de reabrir la configuración.
- En vistas de **equipo** y **operación de plataforma** aparece una recomendación de rol independiente, sin leer información adicional.

## Priorización determinista
- Individual: una ruta inexistente y disponible lleva a explorar; una ruta con avance confiable lleva a continuar; una ruta terminada (lecciones, no certificación) lleva a explorar Radar de Futuro Profesional; una preferencia de carrera lleva al Radar; avisos con contador disponible llevan a notificaciones. Si falló la lectura de progreso, NO se comunica progreso cero ni se afirma que no hay ruta.
- El objetivo de equipo solo lleva a `/inicio?vista=manager` cuando el servidor ya autorizó esa vista.
- Equipo: pendientes y personas están limitados a la estructura autorizada; en un fallo de lectura se ofrece reconsulta sin mostrar `0`.
- Administración: se prioriza la gestión de clientes de acuerdo con conteo autorizado. No se exponen datos de empresas individuales.
- Cada ruta interna está en allow-list de formas conocidas. Nunca se usa contenido arbitrario como URL.
- Mensajes editoriales ES/EN/PT/FR; la lógica no realiza predicciones ni promete resultados.

## Riesgos y límites
- Esta V1 usa reglas locales transparentes, **no un modelo generativo ni costos de tokens**.
- La finalización del onboarding es por **dispositivo/navegador**, no un estado sincronizado entre Android y PC.
- No hay acceso a bases nuevas, cambios de Stripe, migraciones o envíos automáticos de notificaciones.
- El resumen no evalúa el desempeño profesional ni decide ascensos.
- Las pruebas E2E y GitHub Actions permanecen omitidas por decisión expresa del responsable; no se informan como PASS.

## Validación
- Pruebas `tests/smart-welcome.test.mjs` integradas al `prebuild` de Vercel.
- Compilación de Next.js y TypeScript, con Preview READY antes de pasar a Zona de abordaje.
- Confirmar que la página autenticada funciona con su propio rol; las pruebas E2E reales quedan pospuestas.
