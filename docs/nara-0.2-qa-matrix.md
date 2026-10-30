# Nara 0.2 · Puerta de certificación para Codex / QA

**Estado:** En desarrollo, NO certificado para producción.  
**Repositorio:** Garciloga/codezero.  
**PR apilados:** #327 (base main) y #328 (base #327).  
**Último corte de esta matriz:** 30 de octubre de 2026.

## Evidencia existente (no confundir con validación del último HEAD)
- La última preview Nara conocida con estado READY es la del SHA `f99ac01a893170b6b76186f5906eebc6b0e41fd4`, con 120/120 pruebas Nara, TypeScript, Next.js y prerenderizado aprobados en aquella compilación.
- Los commits posteriores (accesos de FAQ revisados, limpieza de borradores y traspaso explícito con `#nara-draft`) **no tienen compilación global aprobada todavía**.
- La primera compilación de los enlaces revisados, SHA `93a0977`, obtuvo 125 PASS y 1 FAIL por un umbral de longitud de un botón; se corrigió después.
- La API de Vercel respondió 402 por `api-deployments-free-per-day`, sin consumir recursos de pago ni realizar despliegue de producción.
- Se ejecutaron tres pruebas locales dirigidas al indicador de traspaso en Node.js: 3 PASS; **no representan un E2E autenticado ni sustituyen `npm run test:nara`**.

## Gate A · Integridad de código y tipos
- [ ] Ejecutar `npm ci` en una copia limpia del commit exacto de #328.
- [ ] Ejecutar `npm run test:nara` (incluye `tests/nara-draft-intent.test.mjs`).
- [ ] Ejecutar `npm run build`; comprobar Next.js y TypeScript sin saltarse errores.
- [ ] Verificar SHA del build = SHA objetivo y preview de Vercel `READY`, cuando la cuota lo permita.
- [ ] Comparar con `main` vigente para detectar cambios concurrentes de módulos de soporte.
- [ ] Documentar cada resultado con SHA, PASS/FAIL/BLOCKED y enlace a evidencia.

## Gate B · Seguridad multiempresa y tickets reales QA
Ejecutar **solo** en Supabase QA, con identidades de prueba explícitamente autorizadas. No reutilizar usuarios reales ni generar tickets en producción.
- [ ] Sesión A: crear ticket, revisar detalle, responder y consultar estado.
- [ ] Sesión B, de otra empresa: intentar abrir y responder ticket A; debe fallar sin filtrar sujeto, descripción ni mensajes.
- [ ] Sesión sin autenticar: `/help/tickets` exige login; enlaces profundos no muestran contenido privado.
- [ ] Ticket propio en `waiting_user`: botón «Continuar con soporte» lleva al campo correcto.
- [ ] Comprobar RLS para `support_tickets` y `support_ticket_messages`.
- [ ] Verificar que backend ignore actor/tenant/priority inventados en peticiones.
- [ ] Ningún dato QA residual, salvo los tickets creados expresamente para una prueba manual aprobada.

## Gate C · Privacidad y traspaso Nara → soporte
- [ ] Conversación nueva: el contenido no se persiste al abandonar la página.
- [ ] Si Nara detecta credencial/tarjeta, impedir incorporarla al historial y mostrar un aviso que no la repita.
- [ ] Excluir un detalle: no aparece en el borrador; los detalles incluidos se conservan.
- [ ] Borrador creado por sesión A no es visible para sesión B.
- [ ] Borrador expirado (>20 minutos) o manipulado se rechaza.
- [ ] Traspaso explícito desde Nara mediante `/help/tickets#nara-draft`: rellena el formulario y elimina el borrador local al consumirlo.
- [ ] Entrada **normal** a `/help/tickets`: no reutiliza borrador previo, lo descarta.
- [ ] Navegación desde un artículo verificado: muestra formulario genérico y no copia chat anterior.
- [ ] Almacén temporal bloqueado por navegador: se preserva el chat en pantalla y se informa del fallo.
- [ ] El ticket **solo** existe después del envío manual válido y su confirmación del backend.

## Gate D · Calidad visual, Android y accesibilidad
- [ ] PC: 1366px y 1920px, temas claro y oscuro, teclado y foco visible.
- [ ] Android: resolución compacta, teclado virtual, desplazamiento del historial, tamaños táctiles, sin barras blancas ni desbordamiento horizontal.
- [ ] TalkBack: nombre accesible de los detalles, contador breve, errores, lista de turnos y botón de enviar.
- [ ] Casos sin FAQ, varias FAQs, turno máximo, error de estado de tickets y ausencia de sesión.
- [ ] Validar que los enlaces son internos y que no se repite una guía ya mostrada.
- [ ] Revisar las dos FAQs históricas exact-pinned y el conjunto de siete guías internas; ninguna otra FAQ histórica se habilita automáticamente.

## Política de salida
**No fusionar, promover ni declarar `READY FOR PRODUCTION`** si existe un fallo P0, si faltan pruebas de aislamiento real o si no hay build del SHA objetivo. Los puntos no realizados deben marcarse BLOCKED, nunca PASS.

La QA sin intervención del propietario puede avanzar en contratos, pruebas unitarias, prebuild y QA SQL aislada. Autenticación real PC/Android puede requerir un navegador y cuentas QA autorizadas.

**Orden de integración a revisar:** cerrar #327, reconciliar #328 con la base de main vigente y preparar una preview única con SHA fijo. Cualquier merge o despliegue productivo requiere autorización explícita.


## Gate adicional: consumo atómico y cambio de sesión
- [ ] \`consumeNaraTicketDraft\` lee el texto de un borrador **solo** si \`#nara-draft\` coincide exactamente. Una navegación sin indicador elimina el borrador sin leerlo.
- [ ] Consumir una vez elimina el borrador. Un segundo intento debe devolver \`null\`.
- [ ] Borrador caducado, adulterado, o de otra cuenta debe eliminarse sin rellenar campos.
- [ ] Si el navegador prohíbe lectura o borrado, el traspaso falla cerrado.
- [ ] Cambiar de usuario debe crear nueva instancia del formulario (\`key={user.id}\`), sin reutilizar campos del anterior.
- [ ] La revisión visual PC/Android y el E2E de dos sesiones reales siguen pendientes.


## Gate adicional: recuperación transparente de borradores
- [ ] Si el traspaso se solicita pero el borrador caducó, falta o es inaccesible, mostrar un aviso sin datos privados y sin afirmar que se creó un ticket.
- [ ] Una visita ordinaria a /help/tickets no muestra falsas advertencias ni lee borradores.
- [ ] Eliminar el indicador de un solo uso #nara-draft tras intentar el consumo, sin reiniciar el historial de navegación.
- [ ] El formulario debe seguir utilizable con sessionStorage o historial restringidos.
- [ ] Estas pruebas no sustituyen el E2E autenticado PC/Android.


## Gate adicional: clasificación honesta de tickets
- [ ] La categoría no debe establecerse como «Problema técnico» si el usuario no eligió una y Nara no tiene una clasificación válida.
- [ ] El formulario requiere elegir explícitamente categoría y módulo antes de enviar.
- [ ] Una sugerencia de Nara válida aparece en el formulario, pero sigue siendo editable.
- [ ] Categorías y módulos desconocidos, de prototipos o eliminados quedan sin seleccionar.
- [ ] Validar estos casos con usuarios QA al realizar E2E autenticado.
