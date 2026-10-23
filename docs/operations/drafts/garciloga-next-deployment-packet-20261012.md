# Garciloga — Próximo paquete de despliegue (BORRADOR)

**Corte de revisión:** 12 de octubre de 2026  
**Estado:** `DRAFT_DOCUMENTATION_ONLY`. No es una compilación unificada, ni una release integrada, ni autorización de producción.  
**Base verificada:** `main@c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`.  
**Fuente de verdad estructurada:** [manifiesto JSON](./garciloga-next-deployment-packet-20261012.json).

## Qué está preparado para el próximo bloque coordinado

| Bloque | Qué se integrará si supera las puertas | PR | Estado |
| --- | --- | --- | --- |
| Interfaz de inicio | Nuevo `/inicio` por rol: alumno, manager, empresa y administración; radar, siguientes pasos y avisos | [#58](https://github.com/Garciloga/codezero/pull/58) | Código y CI del PR aprobados; falta QA de roles reales |
| Experiencia visual | Contraste, relieve, botones, transiciones suaves, mejoras de diseño responsive y estados de interacción | [#55](https://github.com/Garciloga/codezero/pull/55) | Código y CI del PR aprobados; deduplicar con main |
| Experiencia de evaluación | Interacción de decisiones, mensajes, controles accesibles y reportes académicos protegidos por banderas | [#51](https://github.com/Garciloga/codezero/pull/51) | Código y CI del PR aprobados; banderas OFF |
| Feedback y planes | Informe posterior a pruebas Faro, nueve rutas por puesto y exámenes técnicos; recomendaciones 7/30/90 | [#56](https://github.com/Garciloga/codezero/pull/56) | Código y CI del PR aprobados; pendiente integración con #51 y validación humana |
| Resiliencia operativa | Manejo de errores por rate-limit en invitaciones internas; corrección de texto financiero; auditorías de CI y Android estático | [#51](https://github.com/Garciloga/codezero/pull/51) | Mantener centro interno y roles protegidos/OFF |
| Tutor IA interno | Modo de demostración interno, no público, con proveedor externo y llamadas pagadas desactivados | [#51](https://github.com/Garciloga/codezero/pull/51) | Sólo fuente y tests, NO lanzamiento del tutor |
| Android | Mejoras de la fuente Android 1.0.3 y compatibilidad con modo oscuro, teclado y navegación | [#55](https://github.com/Garciloga/codezero/pull/55) | Fuente/compilación, **NO APK publicado**; falta prueba en dispositivo |
| Documentación y anuncios | Actualizar qué es Garciloga, características realmente disponibles, FAQ, notas de versión y borradores de marketing | documentación existente | Preparar y mantener **sin publicar**, Marketing a noviembre sujeto a aprobación |

**Importante:** mostrar aquí funcionalidades no implica que vayan a estar habilitadas para clientes. El paquete debe limitar su publicación a lo validado tras pruebas conjuntas; prototipos y centros internos con banderas apagadas no son funciones públicas.

## Permanecerán bloqueados en borrador y NO se activarán automáticamente

| Capacidad | PR | Por qué no está lista para liberación |
| --- | --- | --- |
| Facturación por período, bloqueo premium y reactivación, cuotas por ciclo, mensuales/anuales, avisos in-app | [#59](https://github.com/Garciloga/codezero/pull/59) | Stripe Test real, Auth/RLS y RPC de cuotas en DB aislada, costos y límites anuales; flag OFF |
| Gemelo digital, consecuencias entre cursos, colas de WFM y aprendizaje adaptativo | [#60](https://github.com/Garciloga/codezero/pull/60) | Motores prototipo probados, pero sin persistencia real, UI, revisión académica, multirol seguro ni experiencias completas |
| RLS académico, centro de roles/finanzas y webhook Stripe mezclados en PR antigua | [#49](https://github.com/Garciloga/codezero/pull/49) | Separar código seguro de cambios Stripe, SQL de producción e integraciones; pruebas reales multiempresa |
| Cursos Coming soon, certificados avanzados, ATS/matching, API externa y badges | planes académicos de Garciloga 4.0 | Contenido y servicios no completados ni validados; las decisiones aprobadas sólo autorizan desarrollo |
| Campañas y publicaciones de Marketing, emails de renovación, SMS | borradores de Marketing | Sin publicación antes de QA y aprobación posterior; noviembre contempla piloto privado, no publicación automática |

## GitHub — estado de solicitudes
Se verificaron las **siete PR abiertas**: #49, #51, #55, #56, #58, #59 y #60. Todas están en **Draft**, ninguna fusionada. En sus HEAD individuales, build, seguridad, Chromium, Firefox y WebKit marcaron **SUCCESS**; eso NO prueba que funcionen juntas. Estas ramas tienen solapamientos reales:
- #49 y #51: permisos administrativos, centro financiero, SQL de propuesta y pruebas.
- #51 y #56: API de decisiones y reproductor de evaluaciones; fusionar una sola versión.
- #49 y #59: webhook de Stripe; no dejar entrar variante Live accidentalmente.
- #59 y #60: motor Faro y políticas de localización; deduplicar origen, mantener separación de facturación.
- #51/#55/#56 fueron creadas antes del último `main` y difieren de él; resolver conflictos, no cherry-pick ciego.

La rama de **este documento** no fusiona ninguno de esos códigos; al consolidar el lote habrá que crear una **SHA integrada nueva**, repetir CI y examinar exactamente el diff.

## Orden del próximo despliegue cuando el propietario lo solicite

1. **Preparación única:** comparar con `main`, eliminar duplicados, seleccionar código seguro de #51 + interfaz #55 + inicio #58 + feedback #56 sólo si obtiene validación académica y de UI.
2. **Banderas de seguridad:** mantener Tutor IA, centro interno, facturación, cursos Coming soon, nuevos certificados y módulos de simulación empresarial no verificados apagados.
3. **Verificación:** tests unitarios, compilación, seguridad, Chromium/Firefox/WebKit en SHA integrada, navegación con alumno/manager/empresa/admin, RLS, regresión Android físico, traducciones ES/EN/PT/FR y revisión accesibilidad.
4. **Facturación y simulaciones:** no incluir activación de #59/#60/#49 sin sus pruebas especiales de Stripe Test, aislamiento DB, integridad académica y autorización concreta. Si siguen bloqueadas, salen del despliegue público y siguen en Draft.
5. **Publicación controlada:** sólo cuando el usuario vuelva a aprobar el alcance exacto, pruebas y reversión. De existir autodeploy de Vercel por merge a `main`, verificar el impacto antes de fusionar.
6. **Después de liberar:** actualizar en Notion y producto misión/visión, ayuda, novedades, roadmap, estado Android, mensajes comerciales y conteo de despliegues a partir de evidencia de despliegue real. No anunciar APK ni módulos ocultos como disponibles.

### En números
- **7 PR preservadas como Draft**
- **4 PR candidatas a consolidación con QA**: #51, #55, #56, #58.
- **3 PR bloqueadas o prototipo no publicable**: #49, #59, #60.
- **0 PR fusionadas por esta operación / 0 despliegues productivos hechos por esta operación**.
- **Fecha del próximo despliegue:** no fijada. El piloto privado de noviembre sigue sujeto a validaciones; Marketing en borrador.

**Esta lista es el alcance candidato, no un compromiso de desplegar lo que aún no está terminado.**

## Ampliación candidata del próximo bloque — tres frentes de Garciloga 4.0 (12 oct)

**La solicitud actual no autoriza publicar módulos no validados.** Se incorpora un camino de integración **condicional** como **piloto interno OFF** y se mantienen los frenos para publicación pública.

1. **Consecuencias entre cursos, gemelo empresarial y WFM (PR #60):** el motor ya conserva decisiones causales sintéticas entre seis áreas; se añadieron pruebas de recorrido completo de seis decisiones, métricas de costo/colas y visibilidad por rol. Para liberar UI y datos reales faltan API autenticada, almacenamiento append-only + replay, Auth/tenant RLS, reset seguro, interfaz, QA de navegador/Android y revisión de contenidos por idioma. No anunciar las 16 capacidades N como implementadas.
2. **Permisos y RLS avanzados (PR #49/#60):** sumadas pruebas con PostgreSQL desechable para acceso de alumno propio vs otro y evento inmutable; aún falta Supabase local con usuarios de prueba separados, ensayos multiempresa, roles/revocaciones, endpoints reales, SQL aplicado en sandbox con rollback, sin fusionar el webhook Stripe de #49.
3. **Especializaciones, certificados y Coming soon (PR #56 y roadmap académico):** nueve briefs de proyecto tienen conformidad editorial general del propietario. Falta dictamen **de las nueve rúbricas/evidencias** (0/9 certificados académicamente), progreso real verificado en servidor, contenidos por curso y revisiones humanas ES/EN/PT/FR. Open Badges firmado con revocación se queda desactivado hasta tener emisor, credenciales y verificación final.

[Checklist técnico de los tres frentes](https://github.com/Garciloga/codezero/blob/feature/garciloga4-approved-crosscourse-20261012/docs/roadmap/garciloga4-next-release-three-fronts-readiness.md). Requiere entorno **Supabase aislado**, sin credenciales reales por chat, identidades ficticias de dos organizaciones y revisión académica individual de rubricas. **No hay migración productiva, no hay deploy ni paquete integrado nuevo probado**.

## Nuevas decisiones generales aprobadas Q01–Q18 · 12/oct (sin autorización de publicación)
**18/18 seleccionadas explícitamente.** [PR #62 Draft](https://github.com/Garciloga/codezero/pull/62) basada en #60: integra lógica pura y pruebas aisladas, **NO** una release preparada ni modificación productiva. [Registro literal de decisiones](https://github.com/Garciloga/codezero/blob/feature/garciloga4-approved-q01-q18-20261012/docs/roadmap/garciloga4-approved-general-Q01-Q18.json).

**Añadidos candidatos a QA, no a visibilidad pública todavía:** Faro individual seis etapas y WFM comparativo (Q01/Q05/Q08); permisos explícitos de manager + cada reinicio autorizado y auditado (Q06/Q07); QA de seguridad/progreso/evidencias (Q04); priorizar CS/Onboarding/Soporte, matriz común y rúbrica específica por puesto, objetivos de servidor + revisión humana (Q09–Q11); indicador privado sin certificados (Q12); ES/EN solo tras aprobación editorial, PT/FR ocultos mientras no la tengan (Q13); diagnósticos rápido/completo sin empleabilidad (Q14); plantillas empresariales ficticias (Q15), ayuda/tickets internos (Q17) y proyecciones financieras sin impuestos personales (Q18). Preparar exclusivamente APK beta **después de QA físico y firma segura** (Q03), copys escritos de LinkedIn/Facebook **sin publicar** (Q16). Q02 obliga a excluir cualquier función no verificada del despliegue.

**Estado de implementación honesto:** son módulos puros para pruebas y guías de publicación; no hay endpoint autenticado, persistencia ni SQL productivo, no hay cierre editorial individual A1–A9, no hay APK firmada ni campañas publicadas. PR #62 permanece **Draft**; los tests de la propia rama deben ser verificados antes de atribuir éxito a su HEAD. Una fase de colaboración compartida requeriría otra QA. No convertir «aprobado para desarrollo» en «listo para publicar».

**No se reabren** E01–E08, N01–N16, F01–F10, T01–T05. P/O no aprobadas siguen excluidas. Único futuro despliegue requiere SHA integrada con seguridad, QA y autorización específica.

## Desarrollo aprobado P/O/D/R/A: 45 decisiones en PR #63 (12 de octubre de 2026)
**Aprobadas literalmente para desarrollo/QA en BORRADOR:** P01–P11, O01–O12 como formulaciones nuevas, D01–D03, R01–R10 y A01–A09 como solicitud de revisión, nunca dictamen académico. Conservar sin modificar E/N/F/T/Q. [PR #63](https://github.com/Garciloga/codezero/pull/63) está en Draft y tiene como base PR #62, que se apoya en PR #60; **no** fusionada con PR #51/#55/#56/#58/#59 ni con `main`.

**Prueba completada:** [QA aislada #38219615531](https://github.com/Garciloga/codezero/actions/runs/38219615531) TypeScript + **37 pruebas sintéticas aprobadas, 0 fallidas** en SHA `c38b8a93dc71a364b04a749796d1a57430f76471`. GitGuardian check SUCCESS sobre esa SHA. No se probó la integración conjunta ni Auth/RLS con Supabase real.

**Añadidos de código inerte/prototipo (NO públicos):**
- Shared Faro ficticio con tickets/KB, matriz GRC, stakeholders/CRM/KAM, cálculo económico de renovación ficticia, roleplays de guion, Git issue/branch/PR simulado, tres postmortems y siete prácticas sintéticas para R01 C.
- Políticas puras de lectura por rol, grants autorizados, moderación de peer review, descriptor de portafolio privado, retos privados agregados, sin API ni persistencia real.
- `/internal/faro-lab-preview` accesible únicamente al owner si se configura bandera **OFF por defecto** `GARCILOGA_FARO_INTERNAL_PREVIEW` en entorno de pruebas; no habilitar en Vercel producción.
- Nueve expedientes de rúbrica individual propuestos con revisión humana **0/9**, ningún certificado ni desbloqueo Coming soon.

**Solo especificaciones/bloqueados:** R07 PWA iOS borrador; O01/O02 requieren Auth/RLS/Storage sandbox y restauración, O08/D01 Stripe Test y margen sin Live, O05/O10 aprobación legal, O12 pruebas Android físico y accesibilidad, contenido de los 7 temas académico profundo, R10 OFF y D03 opción de pago On Hold.

[Informe con estado exacto de todas las 45 decisiones y protocolo QA](https://github.com/Garciloga/codezero/blob/feature/garciloga4-master-45-draft-20261012/docs/operations/drafts/garciloga4-master45-validation-and-release-gates-20261012.md). **Nada nuevo activable en producción sin integrar, probar y obtener autorización posterior.**

## Estado verificado del contenido robustecido — 12/oct/2026 (última revisión)
**PR #63 Draft** commit `4ac717aff61ef831fb5d1df13d5561081f4a07a2`: [GitHub Actions #38223045241](https://github.com/Garciloga/codezero/actions/runs/38223045241) **SUCCESS: 467 pruebas generales, 47 pruebas sintéticas focalizadas, 0 fallos; TypeScript y compilación Next de tipo productivo aprobadas**. GitGuardian SUCCESS. Importante: **no es CI integrada de todas las PR ni prueba real de roles de Supabase ni validación académica humana**.

**Qué SÍ queda apto como CÓDIGO DE BORRADOR PROTEGIDO para considerar en el siguiente paquete, siempre tras integración y autorización:**
1. Catálogo español inédito de 7 módulos × 5 etapas = **35 desafíos** y 105 decisiones de aprendizaje.
2. **Siete casos integradores avanzados** con 21 opciones defendibles; cada alternativa explicita beneficio, costo y riesgo y exige cálculos + justificación.
3. Política pura de cierre de etapa con evidencia distinta verificada y dictamen humano independiente. **No conecta con matrícula ni progreso real**, ni emite certificados.
4. Material de nueve expedientes de calibración A01–A09; **no hay rúbricas aprobadas (0/9)**.
5. Biblioteca ficticia de Service Desk, CRM/KAM, GRC, roleplays, Git y postmortems; sin datos reales ni APIs.
6. Vista de inspección Faro exclusiva owner, no indexable, bajo `GARCILOGA_FARO_INTERNAL_PREVIEW` **OFF** por defecto. Material de prácticas guardado como borrador académico separado de contenidos públicos; guard de imports impide referenciarlo desde una ruta pública.

**Qué NO quedó listo para activar públicamente:** las 35 etapas en la cuenta de un alumno, los siete cursos terminados como rutas comerciales, evaluación server-side con DB real, roles RLS multiempresa, nueve certificados, iOS/Android publicados, pagos/cuotas Stripe Test y traducciones de estos nuevos contenidos (priorizar ES/EN; PT/FR ocultos mientras no haya revisión humana). Solo el código protegido puede pasar a integración, nunca el encendido automático de todas esas funciones.

**Siguiente puerta:** combinar únicamente cambios seleccionados con PR #51/#55/#58/#56 y resolver conflictos en SHA de release nueva; repetir build, Security, Chromium/Firefox/WebKit, QA owner/alumno/manager, revisión editorial y manual Android. Si no pasan, Q02 A exige excluir el módulo defectuoso y conservarlo OFF. **No merger/deploy sin aprobación nueva**.

[Reporte de elegibilidad por componente](https://github.com/Garciloga/codezero/blob/feature/garciloga4-master-45-draft-20261012/docs/operations/drafts/garciloga4-enhanced-content-readiness-20261012.md) · [PR #63](https://github.com/Garciloga/codezero/pull/63).
