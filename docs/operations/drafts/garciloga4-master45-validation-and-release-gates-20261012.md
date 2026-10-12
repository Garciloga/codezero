# Garciloga · Paquete maestro P/O/D/R/A · preparación y bloqueos (12/oct/2026)

**Aprobación:** 45/45 alternativas explícitas. **Autorizado:** solo diseño, programación, documentación y pruebas en borrador. **NO autorización:** merge main, despliegue de Vercel, SQL productivo, Stripe Live, proveedores de pago, publicación social, emisión de certificados, correo/SMS, Android APK publicado.

[Acta vinculante literal](../roadmap/garciloga4-approved-master-45-20261012.json) · [Matriz en Notion](https://app.notion.com/p/3f752732bf948100bbb6f469179bd859) · [PR #63 Draft](https://github.com/Garciloga/codezero/pull/63).

## Capas técnicas: reutilizar, no duplicar
1. **Faro único y WFM:** `garciloga4-simulation.ts`, `garciloga4-cross-course.ts`, `garciloga4-wfm.ts` ya presentes en PR #60; resultados causalmente conectados, no simuladores desconectados.
2. **Escenarios transversales:** `garciloga4-synthetic-workbench.ts` agrega 7 temas de R01=C, Service Desk/KB, CRM/KAM, matriz GRC, roleplays, Git falso y 3 postmortems. `/internal/faro-lab-preview` es owner-only y `GARCILOGA_FARO_INTERNAL_PREVIEW` OFF por defecto. **No activar flag en producción**.
3. **Permisos y práctica social:** `garciloga4-draft-governance.ts` reúne grants explícitos para manager/revisor, peer review privado moderado, portafolio privado y reto agregado por equipo. No sustituye `internal-access.ts`, `portfolio-evidence-policy.ts`, comunidad ni Auth/RLS existente. La API real debe consultar grants frescos en DB y denegar por defecto.
4. **Academia:** `garciloga4-draft-academic-policy.ts` (PR #62) y [9 propuestas de revisión individuales](../../academy/garciloga4-A01-A09-individual-review.DRAFT.json). El paquete aplica cinco criterios ponderados y fallos críticos diferenciados. **0/9 rúbricas finalizadas**, no reabrir 9 briefs ya aprobados.
5. **Negocio y demo:** reutilizar `finance-planning.ts`, `owner-sales-fixture.ts`, `weekly-cases.ts`, `role-practice-cases.ts`, `workspace-sandbox.ts` y controles existentes sin repetirlos.

## Matriz exacta de desarrollo y estado
**Claves de estado:** CODE-DRAFT = código puro/vista protegida existente en esta rama y pruebas aisladas. REUSE-DRAFT = código preexistente reutilizado + criterio listo, pero sin nueva integración. SPEC-DRAFT = especificación o rúbrica, no funcionalidad programada. EXTERNAL-QA = requiere acceso a sandbox, proveedor o profesional. OFF = excluido de publicación.

| ID | Estado actual | Evidencia / siguiente puerta |
|---|---|---|
| P01 A | CODE-DRAFT | Mesa de ayuda/KB/tickets ficticios; falta persistencia por rol y UI interactiva segura |
| P02 A | CODE-DRAFT | Matriz de riesgo residual ilustrativa; estándares y auditoría humanos pendientes |
| P03 B | CODE-DRAFT | Cartera KAM, stakeholders, escenario renovaciones/márgenes; no contratos reales |
| P04 A | CODE-DRAFT + REUSE | Descriptor privado; conectar portafolio existente con Auth/RLS, consentimiento y exportación |
| P05 B | CODE-DRAFT + REUSE | Peer review moderado sobre rúbrica; faltan cola, DB y denuncias/moderación real |
| P06 A | CODE-DRAFT | Tres roleplays guionizados, sin modelo o proveedor |
| P07 A | CODE-DRAFT | Flujo Git/issue/PR ficticio, cero repositorios afectados |
| P08 A | REUSE-DRAFT | Evidencias en `garciloga4-learning-feedback.ts`; historial privado sujeto a Auth/RLS |
| P09 A | CODE-DRAFT | CRM ficticio FARO_ACCOUNT, sin integración externa |
| P10 B | REUSE-DRAFT | Agenda de mentorías existente; permisos y sesiones con usuario de prueba por validar |
| P11 A | CODE-DRAFT | Tres postmortems ficticios con causa, evidencia y mitigación |
| O01 A | EXTERNAL-QA | PGlite existe en PR #60; falta Supabase aislado con usuarios, Auth y RLS real |
| O02 A | SPEC-DRAFT | Restaurar **solamente en sandbox** Auth/Storage con datos sintéticos, documentación de recuperación |
| O03 A | CODE-DRAFT + SPEC | Flags OFF, release gate Q02; rollback y CI sobre SHA integrada pendientes |
| O04 A | SPEC-DRAFT | Revisar alertas en cuenta GitGuardian, distinguir falso positivo vs secreto real; NO suprimir scanner |
| O05 A | SPEC-DRAFT | Recopilar propósito, minimización, plazo y borrado por clase; plazos legales no fijados |
| O06 A | REUSE-DRAFT | Demo owner con fixtures ya existe; reset 0/100 únicamente sandbox. **No alterar Q07 C: el alumno requiere manager para cada reinicio** |
| O07 A | CODE-DRAFT + EXTERNAL-QA | Denegación por defecto para roles, sin acceso amplio owner a evidencias ajenas; Auth/RLS pendiente |
| O08 A | EXTERNAL-QA | Stripe Test + Supabase aislado para asientos, cancelación, duplicación y reembolsos de prueba; no llamar Live |
| O09 A | CODE-DRAFT | Modelo privado de ticket/alerta en Q17 y caso P01; falta cola persistente y asignación real |
| O10 A | EXTERNAL-QA | Revisiones legales humanas de Términos, privacidad, reembolsos y afirmaciones comerciales |
| O11 A | REUSE-DRAFT | Métricas agregadas del piloto Q04; sin PII; aún sin telemetría conectada a producción |
| O12 A | EXTERNAL-QA | Compilación + seguridad + Chromium/Firefox/WebKit + accesibilidad + Android físico |
| D01 A | EXTERNAL-QA | Los importes anual y cuotas esperan Stripe Test y validación de márgenes; NO crear precios |
| D02 A | REUSE-DRAFT | Career Guidance opt-in y privado; modelo existente, sin inferir empleabilidad ni exposición pública |
| D03 A | SPEC-DRAFT | Mejoras gratuitas primero; upgrade Supabase no autorizado |
| R01 C | CODE-DRAFT, CONTENIDO PARCIAL | Siete casos: escalación, implementación de riesgo, integración sin código, brecha de producto, adopción, renovación con ROI y clientes multipaís. Faltan lecciones profundas, UI y rúbricas finales |
| R02 A | REUSE-DRAFT | Priorizar profundización 15 niveles; no declarar niveles terminados por contar briefs |
| R03 A | SPEC-DRAFT + P02 | Riesgo GRC sintético; normas ISO y versiones requieren fuentes verificadas y experto jurídico/técnico |
| R04 A | CODE-DRAFT | Reto voluntario agregado privado por equipo; miembros validados mediante DB pendiente |
| R05 A | REUSE-DRAFT | Reutilizar `development-plan.ts`, `competency-matrix.ts`, matriz/grants para guías 1:1, consentimiento pendiente |
| R06 A | CODE-DRAFT + REUSE | Descriptor de portafolio privado, sin ATS o matching; CV y entrevistas a conectar |
| R07 B | SPEC-DRAFT | PWA compatible con iOS (manifest, service worker sin cachear datos privados, iconos, instalar en Safari) **solo diseño** |
| R08 A | CODE-DRAFT | Falso CRM/Service Desk; hoja ficticia y UI interactiva por implementar |
| R09 A | CODE-DRAFT + REUSE | Plan 30/60/90 y cinco plantillas ficticias Q15; acceso empresarial real pendiente |
| R10 C | OFF | Evaluación de candidatos excluida hasta validación legal, privacidad, sesgos, calibración |
| A01–A09 A | SPEC-DRAFT | 9 expedientes versionados con evidencias/error crítico por puesto. Ninguno autorizado para certificación sin dictamen concreto. |

## Protocolo de QA y seguridad de los frentes remotos
**No realizar ningún paso remoto hasta contar con un entorno aislado sin gastos.** No mostrar credenciales en chats ni GitHub.

### Supabase — O01/O02/O06/O07/O09
1. Tener un proyecto **local** con Docker o sandbox cloud explícitamente separado; jamás conectar al proyecto productivo ni ejecutar `db push` sobre él.
2. Crear exclusivamente usuarios sintéticos de dos organizaciones, dos alumnos, dos managers, revisor, finanzas, soporte y owner.
3. Reproducir los permisos con Auth real y grants en tablas propias; negar acceso cross-org, ascenso desde `user_metadata`, acceso de manager a no asignados, permisos revocados, edición de evidencias, archivos de otra compañía y double-submit.
4. Verificar ciclo de reinicio de alumno: solicita → manager con grant vigente aprueba CADA solicitud → una transacción auditable crea nuevo epoch. Owner puede reiniciar **solo su sandbox demo**, no evadir la aprobación para alumnos reales.
5. Probar respaldo/restauración Auth y Storage **sintéticos**; verificar integridad, no solo que el backup exista. Restauración jamás sobre producción.
6. Auditoría de RLS/servicios/páginas/SQL SQL-review. No declarar «Listo para despliegue» con PGlite únicamente.

### Stripe Test — O08/D01
- El conector Stripe conectado anteriormente correspondía a **Live**: no usarlo.
- Configurar por propietario un contexto Stripe Test/Sandbox con secretos seguros y precios ficticios (sin pegar claves aquí).
- Simular seats, checkout, pago fallido, cancelación, webhook duplicado/fuera de orden, reembolso de prueba, cuotas mensual/anual, recibos y acceso de equipos.
- Comparar costo unitario por evaluación MXN 5 y tarifas/sobreuso hipotéticas de acuerdo con margen; **sin aprobar ni publicar tarifa anual numérica**.
- Sin pagar proveedores adicionales o acceder a Stripe Live.

### Validación académica — P02/R01/R02/R03/A01–A09
- Revisar contenidos existentes en 15 niveles, detectar duplicados, actualizar por disciplina; no crear siete rutas sueltas que repitan contenido.
- 9 rúbricas individuales versionadas con expediente real, cuatro categorías de pruebas adversariales, ejemplo de respuesta, fallos críticos, revisor humano identificado y traducciones ES/EN prioritarias.
- **No** hacer scoring laboral, psicometría, diagnóstico clínico, certificados falsos o acceso público por tener casos en JSON.
- Normas GRC: citar versión vigente y licencia antes de publicar; no reproducir textos protegidos de normas ISO sin derechos.

### Integración y mobile — O03/O12/R07
- Este borrador está en PR #63 (base PR #62→#60), no integrado con PR #51/#55/#56/#58/#49/#59. Crear SHA combinada única tras comparar duplicados y resolver conflictos.
- CI TypeScript, tests de código puro, Postgres desechable, Security, GitGuardian, Chromium/Firefox/WebKit y accesibilidad web. El test de ruta interna comprueba **solo código estático**; QA manual login/owner real pendiente.
- Android: acceso web, OAuth, instalación física, teclado y contraste, HTTPS, firma y regresión de 4 roles. Sin APK público.
- iOS PWA: especificar manifest, instalación Apple mobile Safari y offline seguro; **no habilitar cache de rutas autenticadas ni guardar tokens en CacheStorage**.

### Privacidad/legal/operación — O04/O05/O10/O11
- Restringir datos por finalidad y empresa; evitar logs de tickets reales, user IDs externos y PII; no importar conversaciones.
- Clasificación preliminar: sesiones sintéticas TTL configurable sujeto a consulta legal; evidencias reales plazos según consentimiento/regulación revisados por especialista; certificados solo bajo emisión verificable posterior.
- GitGuardian: analizar alerta en interfaz del propietario; si el valor es secreto, revocar/rotar en proveedor y limpiar historial según protocolo. Solo el titular puede marcar falso positivo cuando hay evidencia concluyente; jamás deshabilitar escaneo para pasar CI.
- Asignar severidad a tickets internos y reportar métricas agregadas. No enviar emails/SMS sin validación de proveedor y permiso.

## Puerta final de liberación
**Para cada módulo:** evidencia de implementación en app (no solo policy), pruebas de acceso real/QA, revisión humana, idiomas, seguridad, privacidad, Android y rollback. Regla del propietario Q02=A: liberar solo lo aprobado por QA, mantener OFF lo demás. **No fusionar automáticamente, no marcar hecho, no desplegar hasta autorización nueva.** Marketing noviembre en borrador.
