# Garciloga Care · Nara 0.1 (primera entrega)

## Objetivo
Guía de soporte con personalidad cálida, precisa y profesional que prioriza a clientes y evita gastos adicionales.

## Alcance incluido
- Interfaz responsiva de Nara en /help#nara, accesible desde el lanzador global de Soporte.
- Respuestas determinísticas extraídas únicamente de FAQs con status=published desde la consulta existente.
- Cuando no hay coincidencia, Nara lo reconoce y ofrece escalar a soporte.
- Handoff al formulario existente /help/tickets: borrador de asunto y descripción, revisable y enviado expresamente por el cliente.
- Borrador efímero local (sessionStorage, 20 minutos), asociado al userId autenticado; no se almacena una conversación en la base de datos.
- Sin llamadas a modelos generativos, sin llaves API nuevas, sin modificaciones a tablas o RLS y sin acceso a tickets de terceros.

## Personalidad y límites
Nara es una guía automatizada, no una persona ni una IA generativa en esta versión.
- Habla con amabilidad, concisión y claridad.
- No inventa soluciones, resultados, políticas de Garciloga ni estados de tickets.
- No solicita contraseñas, datos bancarios o información confidencial.
- No cambia facturación, permisos, membresías ni datos.
- Si no hay artículo aplicable, deriva al cliente al sistema de soporte existente.

## Seguridad multiempresa
El asistente recibe exclusivamente FAQs publicadas, idénticas a las que ya muestra /help.
La creación e historial de tickets se mantienen en el flujo autenticado existente, conservando sus controles de acceso, límites e idempotencia.
El borrador en el navegador se vincula al userId y se elimina al leerlo; no se envía en URL ni a terceros.
La UI jamás invoca createAdminSupabase o un proveedor IA.

## Validación
- Ejecutar: node --test tests/nara-guidance.test.mjs
- Revisar /help en PC y Android, ambos temas, teclado y lector de pantalla.
- Probar sin sesión y con sesión; verificar que el cliente confirme y envíe el ticket.
- Revisar RLS y acceso cruzado empresarial en pruebas QA antes de habilitar Nara en producción.

## Pendiente para siguientes entregas
- Analítica de resolución, métricas y seguimiento de tickets.
- Base editorial de conocimiento versionada, auditoría de contenidos y localización completa.
- Respuestas generativas opcionales con presupuesto y consentimiento explícitos.
- Pruebas E2E de accesibilidad, movilidad y aislamiento multiempresa.

## Refuerzo del segundo corte
- Búsquedas con términos completos y exigencia de coincidencia fuerte en títulos o palabras clave. Una mención incidental en el cuerpo de una respuesta ya no habilita una recomendación.
- El traspaso a soporte se valida de forma determinista (misma cuenta, formato y caducidad de 20 minutos).
- El borrador se elimina de la sesión al consumirlo y nunca crea automáticamente el ticket.
- Se añadieron pruebas de coincidencias, caducidad, sesiones cruzadas y contratos de integración de soporte.
- `npm run test:nara` se ejecuta como requisito durante `npm run build`.
- No se agregó acceso a tickets empresariales, tablas, proveedores de IA o claves externas.
