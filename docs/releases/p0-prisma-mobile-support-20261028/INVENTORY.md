# Inventario y matriz de reconciliación

Snapshot verificable: [sources.json](sources.json). Árbol de archivos: [repository-files.txt](repository-files.txt).
`main` obtenido por Git: `0f99ac02f44683f386f011ec92c0a5c0e815c876`; `detroid`: `616b58be362b22cdba9400e3757fc87427ab0dbe`.
El base_sha anunciado por #262 era otro (`6554070…`): no se usó como HEAD de main. La candidata contiene el main obtenido por fetch.

| Área | Código existente reutilizado | Estado resultante / falta real |
|---|---|---|
| Motor 01 | engine, attempt-service, causal-audit, saved-comparison, retrospectivas | Integrado; replay determinista y privacidad de comparación conservados |
| Narrativa 02 | 24 escenarios, editorial, rutas, translations, ending-gates | Fuente integrada; sólo capítulo inicial ejecutable. 23 capítulos sin publicación, gates finales sin cableado/versionado de runtime, progresión transversal pendiente |
| Competencias 03 | competency-view/intelligence-reader, adaptive academy, passport, evolution | Ya contenido en detroid; conservado. Formación/pasaporte actuales usan evidencia canónica; composición adaptativa/evolución personal conectada; empleados conservan /positions |
| Corporativo 04 | team-simulation, editor, versioning, evaluation, company-library, analytics, SQL/RLS | Ya contenido en detroid; persistencia preparada y analítica conectada detrás de bandera. Gestión/editor/asignaciones carecen de interfaces HTTP/UI completas |
| Experiencia 05 | experience-surface, árbol, comparación, competencias, enterprise-dashboard | Integrada en experiencia personal y dashboard corporativo sellado. Porcentajes gruesos corporativos no se convierten en conteos ficticios |
| Integración 06 | experience-reader, presentation, player, orquestación | Reconciliada con fuente posterior y DBA; no se copian versiones antiguas de 03/04 |
| Seguridad | workspaceUser, permisos lab, RLS existente, position guards de #274 | Política personal vuelve a consultar sesión/plan; snapshots de permisos del laboratorio sólo service_role |
| Academia | intentos, submissions, receipts, revisión humana, learning_evidence_history | Integrado para account-in-risk@1; no concede certificación. Mapeos de los otros capítulos pendientes |
| Android | WebView, navegación segura, widgets, Gradle, herramientas | Base fuente 1.2.1 preservada. APK histórico 1.2.0 DEBUG en cuarentena; no hay nuevo release firmado |
| iOS | SwiftUI/WKWebView, OriginPolicy, widgets, project.yml/build-ios.sh | Base conservada; App Store no publicada; compilación Apple pendiente |
| Descargas | /descargas, metadata, header/footer/enlaces existentes | Reutilizado; APK inhabilitado y retirado de public. Play/App Store Próximamente |
| Soporte | support_tickets/messages/events, mutate_support_ticket, catálogo 23+otro, imagen privada | Sin tablas duplicadas. Plan histórico promovido desde #274 a SQL separado; listado/detalle operador y cliente conectados |

## Duplicados, incompatibilidades y decisiones

- Frentes 03/04 tienen cero commits propios pendientes frente a detroid: no mezclar sus árboles antiguos ni borrar el frente complementario.
- Se integró primero `feat/detroid-chat-06-reconciled-dba`, luego la composición más reciente de 06 y #272, #273, #274; ningún PR fue fusionado en main/detroid.
- Conflictos add/add: servicios de comparación y causalidad eligen controles finales de identidad/permisos más recientes de 06; componentes eligen serialización por allowlist. Se conserva runner DBA de la reconciliación.
- Catálogo congelado de 06 conservado junto a correcciones narrativas #272; no se publican traducciones borrador.
- CompetencyPanel conserva `summary` canónico y `scopedPositionOnly`; revisión conserva actividad Detroid y learningReviewerAccess. package.json conserva scripts de ambos frentes.
- Merge automático alteró fixture histórica y SQL canónico DBA: restaurados a la fuente DBA. Se conserva huella histórica y se evita reescribir una migración canónica por un cambio auxiliar.
- SQL del laboratorio se mueve desde drafts a migrations (una única fuente); scripts y test de store actualizados. No aplicar también el antiguo draft.
- Snapshot de soporte extraído del borrador comercial #274; no instala descuentos, Stripe ni otro sistema de tickets.

No hay conflictos Git sin resolver. Los pendientes funcionales anteriores son código pendiente, no QA pendiente.

Relectura de PR: pr-sources.json. Durante esta sesión #267 avanzó de fbf6fb247b5d26c77e53945d6ef01b7221d2c770 a b7b70b14b216085f18387dc3b8f3536f9e913b2d por trabajo ajeno; no se modificó ni se incorporó su nueva documentación. Su vínculo se conserva sin sobrescrituras.

## Cierre de código de la continuación

Referencia actual: FINAL-SCOPE.md, CHECKPOINT.md y scope-validation.json. Se conservan los estados externos pendientes (aprobaciones, dispositivos, certificación y publicación) separados del porcentaje de implementación. No se activaron funciones públicas, pagos ni artefactos nuevos.
