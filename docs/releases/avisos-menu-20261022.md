# Avisos y posición del menú móvil · 22 octubre 2026

## Problema confirmado

Producción registró `NOTIFICATIONS_UNAVAILABLE` en `/notifications`, digest `4027465296`, a las 07:21:38 UTC. Los registros de PostgreSQL mostraron `permission denied for table mentoring_requests`. La tabla no concede SELECT al rol authenticated: el módulo de mentorías utiliza lectura del servidor, pero el agregador de avisos intentaba leerla con el cliente del usuario.

## Corrección

- Leer únicamente id, estado y fecha de las mentorías mediante el cliente servidor existente, filtrando obligatoriamente learner_id por el usuario autenticado. No se amplían grants ni se modifican políticas.
- Aislar fallos de fuentes independientes, conservar los avisos que sí se pueden consultar e indicar feed incompleto. Preferencias y estados de lectura siguen fallando de forma cerrada para no ignorar categorías desactivadas ni inventar estados.
- Mantener errores de carga dentro de Avisos con un enlace para reintentar. La campana no presenta un fallo como ausencia de avisos.
- Bajar el menú móvil, alinear las etiquetas por la base y evitar duplicar el inset inferior cuando la app Android ya aplica márgenes de barras del sistema. La detección de user-agent es exclusivamente visual.

## Validación

Suite completa: 816 PASS, 0 FAIL. TypeScript y build PASS en Vercel Sandbox. Cuatro nuevas pruebas cubren lectura de mentorías limitada al usuario, fallos de fuentes independientes, fallo cerrado de preferencias/estados y solicitudes sin sesión.

No se generó un APK nuevo; se modifica la interfaz web que carga la app instalada. No se ha validado visualmente en el teléfono físico.
