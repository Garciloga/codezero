# Garciloga 4.0 — Ruta de cierre para incluir tres frentes en un próximo despliegue
**Fecha:** 12 octubre 2026. **Tipo:** borrador protegido, sin habilitación pública, sin migración, sin costo.
**Aprobaciones previas que se respetan:** E01–E08 y N01–N16; F01–F10 y T01–T05 en PR #59, separados. Los bloques P01–P11 y O01–O12 no están aprobados automáticamente. Ninguna selección permite habilitar Stripe Live, RLS productivo ni certificar alumnos sin QA.

## Definición alcanzable del siguiente paquete: un piloto contenido
No prometer 16 simuladores avanzados, organizaciones en tiempo real ni certificación automática. La primera unidad es **una empresa sintética «Faro»**, con **seis etapas secuenciales** que cubren Onboarding, Soporte, Workforce Management, War Room, Key Account Management y GRC. Un alumno experimenta decisiones causales: los errores de implementación generan contactos en Soporte/WFM; los incidentes alteran confianza/renovación; las concesiones sin autorización generan hallazgos GRC. Mantener 6 cursos con estado compartido y evidencia, pero **no reutilizar datos entre alumnos/empresas sin consentimiento y Auth/RLS real**.

### 1. Empresa simulada y WFM — gates L1–L7
- L1 **Código ya existente:** `lib/garciloga4-simulation.ts`, `lib/garciloga4-cross-course.ts`, `lib/garciloga4-wfm.ts`; `garciloga4-learning-feedback.ts` para feedback orientativo sin juicio laboral.
- L2 **Pruebas existentes:** causa/efecto Onboarding→Soporte/WFM, idempotencia, protección sintética por rol, comparación de backlog a igual costo.
- L3 **Pruebas añadidas:** `tests/garciloga4-longitudinal-pilot.test.mjs` compara seis etapas completas y redacción por rol; `tests/garciloga4-simulation-rls-pg.test.mjs` verifica propuesta SQL en Postgres desechable.
- L4 **Bloqueado:** conectar eventos a un **usuario real autenticado**, scope de empresa/simulación, append-only con clave de idempotencia, revisión de roles en servidor, aislamiento RLS y rate limits; los actuales SQL solo son DRAFT. No ejecutar SQL de `docs/drafts` en producción.
- L5 **Bloqueado:** UI web táctil/mobile para leer el estado generado desde servidor, pasar de una etapa a la siguiente, adjuntar razones/evidencias de forma segura, reanudar desde otro dispositivo y reiniciar exclusivamente el propio escenario.
- L6 **Bloqueado:** QA de cuatro idiomas, accesibilidad, pruebas Android, QA de decisiones en contexto comercial sin revelar hechos reservados entre roles.
- L7 **QA:** dos organizaciones ficticias, mínimo 1 learner + 1 manager por cada una, un operador y un intruso, 6 etapas con casos adversariales, reenvío duplicado y estados concurrentes; sin personas reales.

### 2. Permisos y RLS avanzados — gates S1–S6
- S1 Reutilizar matrices y verificaciones PGlite de `scripts/draft-course-assignment-db-check.mjs` de main y propuesta RLS `docs/operations/drafts/20261011_merge_submission_read_policies.sql` en PR #49.
- S2 **Modelo conservador de piloto:** cada alumno lee solo su ejecución/decisiones; el manager ve reportes de su equipo **solo cuando existe un permiso vigente en DB**, con campos filtrados; administrador de plataforma no debe suplantar estudiantes ni revelar datos entre empresas.
- S3 Ningún cliente autenticado ejecuta RPC de corrección, inserción privilegiada, recompensas, emisión de certificados o edición de evidencia. Servicio realiza primero validación de identidad, acceso a empresa/curso y estado; DB impide acceso directo por grants + RLS.
- S4 Probar deny by default: alumno A/empresa B, manager sin vínculo, supervisor con acceso revocado, invitación caduca, usuario suspendido, perfil multiempresa, solicitudes alteradas, API cross-tenant, reprocesamiento y update/delete de eventos.
- S5 Todo SQL pasa por **Supabase local o sandbox separado**: reproducir Auth y policies, `supabase test db`, `pg_policies`, migración/rollback, backup de recuperación y pruebas después de revocar permisos. Prohibido ejecutar contra el proyecto productivo.
- S6 Ejecutar auditoría de rutas Next.js + RPC existentes (no basta con probar la tabla nueva), con bandera OFF hasta verificar e integrar; PR #49 se debe separar del webhook Stripe y otras funciones de alto riesgo.

### 3. Especializaciones / certificados / Coming soon — gates A1–A7
- A1 Se respetan los **nueve briefs A1–A9** que el propietario aceptó editorialmente en Notion. **No volver a pedir la aprobación general**. Aún faltan dictámenes de cada rúbrica, evidencia y ejemplos **0/9 certificados académicamente**.
- A2 Rúbricas transparentes por evaluación: documentación + evidencia verificable, razonamiento de alternativas, cálculos cuando corresponda, gestión de riesgo, comunicación/handoff, decisión y revisión humana; versión exacta y criterio de error crítico.
- A3 Garantía de progreso: pasar nivel exige decisión razonada + evidencia + rúbrica y verificación en servidor; escribir “terminé” no puede certificar competencia; reintentos cambian contexto y dejan historial.
- A4 Para el primer piloto, conectar **solo rutas que han superado revisión y pruebas** al recorrido de empresa simulada. Las restantes quedan Coming soon y no podrán matricular alumnos ni emitir credenciales.
- A5 Certificados: no emitir públicamente Open Badges firmados/revocables hasta que existan emisor verificado, firma, verificador, revocación, evidencia autorizada, privacidad/consentimiento y auditoría; N13 es una aprobación de desarrollo, no certificación lista.
- A6 Traducción ES, EN, PT, FR revisada en contenido técnico por humanos, no solo cobertura de cadenas automáticas. Validación de accesibilidad y terminología y de cada rúbrica.
- A7 Dueños de dictamen: propietario para criterios editoriales/comerciales (ya aceptó briefs), evaluador experto por disciplina para veredicto individual de nueve proyectos, ingeniería para Auth/progreso/RLS y QA por idioma.

## Información que requiere participación del propietario
1. **Entorno aislado:** habilitar Supabase local con Docker en Windows o proporcionar acceso a un *proyecto exclusivamente de pruebas* separado, sin enviar credenciales por chat. Podemos comenzar con PGlite y GitHub; para validar Auth/RLS con usuarios reales de ensayo será indispensable ese entorno.
2. **9 rúbricas:** elegir una revisión rápida de cada expediente A1–A9 en el centro académico ya preparado: aprobar/ajustar rúbrica, criterios de fallo crítico, entregables de evidencia y correcciones. No repetir decisión editorial del caso.
3. **Usuarios ficticios de QA:** confirmar disponibilidad de 2 organizaciones y perfiles alumno, manager/supervisor y owner de prueba, sin acceso a clientes reales; estas identidades se crean solo en sandbox.
4. **Revisión multilingüe:** revisión por personas competentes de términos técnicos y rúbricas en ES/EN/PT/FR. Las traducciones generadas son borrador hasta revisión.
5. **Permiso de publicación:** **no está otorgado por este pedido**. Una vez completas CI integrada, RLS aislada, Android, contenido y rollback, el propietario confirma qué elementos pasan de Coming soon a visibles.

## Estado del paquete (evitar titulares inexactos)
- **Demo local con historia sintética:** motor/proyecciones y pruebas de regresión; no interfaz persistente, no producto desplegable aún.
- **RLS:** SQL de simulación es un borrador de propiedad individual, **no** autorización de empresa multirol; pruebas PGlite aíslan, pero no validan una configuración Supabase real.
- **Nueve capstones:** 9/9 briefs con conformidad editorial general; 0/9 dictámenes completos individuales; certificados avanzados no disponibles.
- **Para próximo release:** únicamente *código apagado de piloto* podría entrar tras CI integrada y verificación de flags; activar cursos, reportes de otros usuarios o insignias exige gates anteriores y autorización posterior.
- **No activaciones:** sin Stripe Live, sin migraciones productivas, sin cambios de precio/cuota, sin mensajes ni marketing publicados, sin APK nuevo.
