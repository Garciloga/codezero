# Checkpoint Garciloga 360° · 23 octubre 2026

Último commit de código probado: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`. Rama: `work/garciloga-360-validation-20261023`. Base main revalidada: `5d32b5ff7db984462839063bf32b60b30e4a2384`.

## Resultado del ciclo

No se completaron ni certificaron las diez implementaciones. Se terminó un lote funcional de búsqueda y navegación y se corrigieron dos controles de importación/distribución. No hay implementaciones completas certificadas como LISTAS PARA DESPLIEGUE.

- Buscador: se recuperó sin cambios el filtro de #141 desde Zona #76 y se conectó mediante GET al catálogo actual, conservando tarjetas detalladas y contenido nuevo. Busca títulos, puesto y títulos de contenido público en los cuatro idiomas. Añade navegación a los quince niveles sin duplicar el catálogo.
- Importación: rechaza columnas equivalentes duplicadas (correo/email, rol/role, nombre/full_name) antes de producir filas para staging. Mantiene las transacciones, permisos y auditoría existentes.
- Android web: exige tamaño, fecha válida, canal y tipo de firma, además de versión, SHA-256 y URL HTTPS terminada en .apk. Una firma debug únicamente se admite como beta y se etiqueta expresamente. Muestra metadatos e instrucciones. **La configuración no comprueba por sí sola la firma ni los bytes del APK remoto**: siguen siendo puertas manuales de publicación.
- Accesibilidad: se corrigió el ID del selector de idioma público para que no colisione con el shell en el detalle del catálogo; se añadió una comprobación de unicidad en navegador.
- Autodeploy desactivado expresamente para esta rama. No se creó PR duplicado, no se modificó #76 y no se fusionó ni desplegó este lote.

## Evidencia de pruebas

- `npm test`: **1,138 PASS / 0 FAIL / 0 SKIP** sobre `69b8e9d33b207bd7696e0c4ab3742668a513eae1`.
- `npm run typecheck`: exit 0. Compilación completa en el servidor descartable de pruebas: prebuild y Next build aprobados antes de servir. No implica despliegue.
- Navegador final: **180 PASS / 0 FAIL / 0 SKIP** sobre `69b8e9d33b207bd7696e0c4ab3742668a513eae1` (60 escenarios × escritorio, Android emulado y tablet, todos Chromium). Incluye 24 comprobaciones del incremento de programas/descargas, cuatro idiomas, teclado, acentos, contenido, ausencia de resultados, entrada no confiable, quince destinos, unicidad de IDs y descarga cerrada. Usa Auth/PostgREST sintéticos.
- Regresión anterior al incremento del catálogo: **156 PASS / 0 FAIL** (52 escenarios por 3 perfiles). Usa Auth/PostgREST sintéticos. No se atribuye como E2E real ni nueva certificación de cada módulo.
- `npm run test:database`: exit 0, ocho scripts PostgreSQL PGlite; 87 líneas PASS, no 87 casos E2E ni 87 aserciones totales. Esquemas mínimos dependientes; no valida infraestructura remota.
- Auditoría axe: **12 escaneos, 0 violaciones detectadas, 0 desbordamientos** a 320/768/1440 px en claro/oscuro de catálogo y detalle. Los IDs duplicados y etiquetas múltiples están corregidos; solo queda `color-contrast` como comprobación incompleta. Requiere revisión humana: no es WCAG certificada. Las capturas nuevas no constituyen una referencia visual aprobada. Ver `programs-axe.json`.
- QA real PostgreSQL: **35/35 comprobaciones ok=true**, proyecto `garciloga-qa`, script `scripts/qa/role-e2e.sql` con SHA-256 `f3b67ade35e3927d7596e9ed65e18b925004784c937d11f7246b3fc5c2cfcf94`. La excepción `E2E_RESULT` es intencional y revierte el bloque. Después: 0 usuarios y 0 compañías sintéticos. Son comprobaciones SQL con claims de sesión simuladas, no 35 E2E comerciales; el comentario histórico del script que cita 36 no se utiliza como resultado.
- No ejecutadas: sesiones reales de navegador contra QA, Stripe Test remoto, Android nativo/físico, firma release, descarga del binario final y lector de pantalla manual. Su número total de casos todavía es N/D.
- Primeros intentos fallidos conservados: caché npm fuera del workspace, sockets EPERM sin red, traducciones incompletas y ejecución sin aislamiento con interferencia de entorno entre pruebas Stripe. Se corrigieron caché/red/traducciones y se usó de nuevo la suite aislada normal. No se alteró la lógica Stripe para ocultar fallos.

## Estado de los diez módulos

| # | Implementación | Desarrollo | QA | Listo despliegue | Restante | Estado |
|---|---|---|---|---|---|---|
| 01 | Recorrido guiado | N/D | N/D | N/D | N/D | Código en main; recorrido autenticado pendiente |
| 02 | Buscador avanzado | N/D | N/D | N/D | N/D | Incremento funcional probado; aceptación accesible/visual pendiente |
| 03 | APK Android | N/D | N/D | N/D | N/D | Metadatos seguros; falta APK release y prueba física |
| 04 | Centro móvil | N/D | N/D | N/D | N/D | Código en main; proveedores y dispositivos pendientes |
| 05 | Centro de operaciones | N/D | N/D | N/D | N/D | Código existente; conciliar #142 y E2E real |
| 06 | Gestión empleados | N/D | N/D | N/D | N/D | Código existente; conciliar #144 y concurrencia/E2E |
| 07 | Soporte avisos y BI | N/D | N/D | N/D | N/D | Conciliación Zona/main incompleta |
| 08 | Pagos USD | N/D | N/D | N/D | N/D | Código USD existente; Stripe Test y fiscalidad pendientes |
| 09 | SkillProof y Career GPS | N/D | N/D | N/D | N/D | Código existente; persistencia/revocación/E2E por certificar |
| 10 | Importación masiva | N/D | N/D | N/D | N/D | Ambigüedad de columnas corregida; E2E real pendiente |

**General completado: N/D. General restante: N/D.** N/D no significa 0% ni ausencia de desarrollo. Existe código operativo y evidencia parcial, pero no aceptación trazada de todos los requisitos.

## Método y conteos

Se desglosaron 148 requisitos, peso total 341. Peso 2: funcionalidad/integración/prueba; peso 3: seguridad, datos, permiso, transacción o proveedor sensible. La matriz está en `requirements-20261023.json`; abrir PR o escribir documentación no suma avance.

Avance = 100 × suma de pesos de requisitos completos y verificados / suma de pesos. Restante = 100 − avance. No se han marcado como aceptados requisitos completos por inferencia de pruebas parciales. Desarrollo, QA y preparación completos conservan N/D mientras falte la relación exhaustiva requisito → evidencia → SHA → entorno. El número de actividades aceptadas por módulo y los casos reales no ejecutados es N/D; los requisitos que aún requieren certificación se enumeran abajo.

## Producción y Zona de abordaje

- Vercel, consulta de solo lectura: `dpl_BuD96qaridcqCDU2tA6X3iahECfo`, producción READY, alias `codezero-nine.vercel.app`, SHA `5d32b5ff7db984462839063bf32b60b30e4a2384`. Corresponde al estado previo al lote; no certifica activación ni todos sus flujos.
- PR #198 y #220: sus HEAD son ancestros de main; #220 figura fusionado. #198 todavía figura abierto aunque su código está en main por otro linaje. No reintegrarlos.
- Zona #76: `release/zona-de-abordaje-20261013`, SHA `c88bb9eae10de97f305686fafb8069895510ca9a`, DRAFT, divergente. main tiene 400 commits exclusivos y Zona 494. Comparación de árboles completa: 1,302 archivos cambiados; 239 rutas solo en Zona. No significan 239 funcionalidades faltantes.
- El conector limitaba la lista de comparación a 300 archivos; se completó el inventario mediante git local. Se recuperó únicamente el filtro de programas, verificando que las tarjetas actuales eran más recientes. **La conciliación de las otras 239 rutas no está terminada.**
- Stripe Live, secretos, proveedores de correo, permisos críticos y producción no fueron modificados.

## Punto exacto de detención por implementación

### 01 · Recorrido guiado

Último punto completado: Código de #198 contenido en main; pruebas estáticas y de shell no certifican el recorrido autenticado.

Referencia: PR #198; fuente actual `app/components/first-visit-guide.tsx`. Commit actual de referencia: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`; rama de este ciclo arriba. Las SHA/ramas exactas de los PR fuente constan en `github-snapshot.json`.

Desarrollo: N/D. QA: N/D. Preparación: N/D. Restante: N/D. Actividades completas aceptadas: N/D. Pruebas aprobadas/fallidas/no ejecutadas del módulo completo: N/D; resultados concretos del ciclo están en `evidence-20261023.json`.

Requisitos por certificar: 12; peso 24. No todos requieren código nuevo.

- 01-01 · Integrar versión actual (peso 2).
- 01-02 · Compatibilidad de navegación (peso 2).
- 01-03 · Presentación inicial (peso 2).
- 01-04 · Omisión (peso 2).
- 01-05 · Finalización (peso 2).
- 01-06 · Reapertura (peso 2).
- 01-07 · Preferencias independientes por usuario (peso 2).
- 01-08 · ES EN PT FR (peso 2).
- 01-09 · Escritorio tablet Android (peso 2).
- 01-10 · Compilación (peso 2).
- 01-11 · Pruebas funcionales (peso 2).
- 01-12 · Validación autenticada (peso 2).

Siguiente acción: Probar primera visita, omitir, finalizar y reabrir con dos usuarios y cuatro idiomas en QA.

Condición de 100%: completar y vincular evidencias de cada requisito y puertas generales (build, TypeScript, regresión, permisos, datos, migraciones/reversión cuando aplique, E2E crítico real y compatibilidad móvil), en SHA exacta conciliada. No basta una interfaz o prueba sintética.

### 02 · Buscador avanzado

Último punto completado: Filtro de #141 recuperado sin cambios; formulario GET sobre tarjetas actuales; enlaces a los 15 niveles.

Referencia: PR #141; fuente actual `app/(public)/programas/page.tsx`. Commit actual de referencia: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`; rama de este ciclo arriba. Las SHA/ramas exactas de los PR fuente constan en `github-snapshot.json`.

Desarrollo: N/D. QA: N/D. Preparación: N/D. Restante: N/D. Actividades completas aceptadas: N/D. Pruebas aprobadas/fallidas/no ejecutadas del módulo completo: N/D; resultados concretos del ciclo están en `evidence-20261023.json`.

Requisitos por certificar: 12; peso 25. No todos requieren código nuevo.

- 02-01 · Integración con catálogo actual (peso 2).
- 02-02 · No duplicar funcionalidades (peso 3).
- 02-03 · Buscar por nombre (peso 2).
- 02-04 · Buscar por puesto (peso 2).
- 02-05 · Buscar por contenido (peso 2).
- 02-06 · Navegación a niveles (peso 2).
- 02-07 · Responsive (peso 2).
- 02-08 · Accesibilidad (peso 2).
- 02-09 · Teclado (peso 2).
- 02-10 · Lectores de pantalla (peso 2).
- 02-11 · Regresión visual (peso 2).
- 02-12 · Regresión funcional (peso 2).

Siguiente acción: Cerrar pruebas de navegador del buscador y revisión de lector de pantalla; certificar SHA final.

Condición de 100%: completar y vincular evidencias de cada requisito y puertas generales (build, TypeScript, regresión, permisos, datos, migraciones/reversión cuando aplique, E2E crítico real y compatibilidad móvil), en SHA exacta conciliada. No basta una interfaz o prueba sintética.

### 03 · APK Android

Último punto completado: 1.2.0 versionCode 9 en main; descarga existente ampliada con metadatos y bloqueo debug comercial. No APK nuevo compilado en este ciclo.

Referencia: PR #220; fuente actual `mobile/android/app/build.gradle.kts`. Commit actual de referencia: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`; rama de este ciclo arriba. Las SHA/ramas exactas de los PR fuente constan en `github-snapshot.json`.

Desarrollo: N/D. QA: N/D. Preparación: N/D. Restante: N/D. Actividades completas aceptadas: N/D. Pruebas aprobadas/fallidas/no ejecutadas del módulo completo: N/D; resultados concretos del ciclo están en `evidence-20261023.json`.

Requisitos por certificar: 12; peso 27. No todos requieren código nuevo.

- 03-01 · Estado real código Android (peso 2).
- 03-02 · Correcciones nativas pendientes (peso 3).
- 03-03 · Márgenes y barras y navegación (peso 2).
- 03-04 · Compatibilidad web (peso 2).
- 03-05 · Compilar APK 1.2.0 (peso 2).
- 03-06 · Instalar Android físico (peso 2).
- 03-07 · Verificar firma (peso 3).
- 03-08 · Verificar integridad (peso 3).
- 03-09 · Preparar distribuible (peso 2).
- 03-10 · Descarga en página oficial (peso 2).
- 03-11 · Mostrar versión fecha tamaño hash (peso 2).
- 03-12 · No presentar debug como comercial (peso 2).

Siguiente acción: Preparar SDK 36, ejecutar lintDebug y assembleRelease, firmar con clave autorizada y completar registro físico; configurar descarga solo tras verificar archivo.

Condición de 100%: completar y vincular evidencias de cada requisito y puertas generales (build, TypeScript, regresión, permisos, datos, migraciones/reversión cuando aplique, E2E crítico real y compatibilidad móvil), en SHA exacta conciliada. No basta una interfaz o prueba sintética.

### 04 · Centro móvil

Último punto completado: Código #220 contenido en main. Capacidades distinguen local/existing/blocked; FCM APNs y dispositivos siguen pendientes.

Referencia: PR #220; fuente actual `lib/mobile-capabilities.ts`. Commit actual de referencia: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`; rama de este ciclo arriba. Las SHA/ramas exactas de los PR fuente constan en `github-snapshot.json`.

Desarrollo: N/D. QA: N/D. Preparación: N/D. Restante: N/D. Actividades completas aceptadas: N/D. Pruebas aprobadas/fallidas/no ejecutadas del módulo completo: N/D; resultados concretos del ciclo están en `evidence-20261023.json`.

Requisitos por certificar: 19; peso 42. No todos requieren código nuevo.

- 04-01 · Centro móvil personalizado (peso 2).
- 04-02 · Adaptive Workspace (peso 2).
- 04-03 · Preferencias de visualización (peso 2).
- 04-04 · Offline seguro (peso 3).
- 04-05 · Sincronización cifrada (peso 3).
- 04-06 · Notificaciones locales (peso 2).
- 04-07 · Notificaciones push (peso 2).
- 04-08 · Captura cámara (peso 2).
- 04-09 · Audio (peso 2).
- 04-10 · Video (peso 2).
- 04-11 · QR (peso 2).
- 04-12 · Widgets (peso 2).
- 04-13 · Accesos rápidos (peso 2).
- 04-14 · Recordatorios estudio (peso 2).
- 04-15 · Biometría opcional (peso 3).
- 04-16 · Compartir (peso 2).
- 04-17 · Calendario (peso 2).
- 04-18 · Permisos y privacidad (peso 3).
- 04-19 · Oscuro claro (peso 2).

Siguiente acción: Aplicar matriz M1-M12 en QA real y teléfonos; comprobar flags OFF y consentimientos sin activar proveedores.

Condición de 100%: completar y vincular evidencias de cada requisito y puertas generales (build, TypeScript, regresión, permisos, datos, migraciones/reversión cuando aplique, E2E crítico real y compatibilidad móvil), en SHA exacta conciliada. No basta una interfaz o prueba sintética.

### 05 · Centro de operaciones

Último punto completado: Existe centro en main; #142 divergente, requiere comparación por incrementos. No heredar certificación de otras SHA.

Referencia: PR #142; fuente actual `app/internal`. Commit actual de referencia: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`; rama de este ciclo arriba. Las SHA/ramas exactas de los PR fuente constan en `github-snapshot.json`.

Desarrollo: N/D. QA: N/D. Preparación: N/D. Restante: N/D. Actividades completas aceptadas: N/D. Pruebas aprobadas/fallidas/no ejecutadas del módulo completo: N/D; resultados concretos del ciclo están en `evidence-20261023.json`.

Requisitos por certificar: 12; peso 28. No todos requieren código nuevo.

- 05-01 · Integrar centro existente (peso 2).
- 05-02 · Acceso por rol (peso 3).
- 05-03 · Permisos servidor (peso 3).
- 05-04 · Paginación (peso 2).
- 05-05 · Visualización colaboradores (peso 2).
- 05-06 · Gestión accesos (peso 2).
- 05-07 · Revocación accesos (peso 3).
- 05-08 · Aislamiento organizaciones (peso 3).
- 05-09 · Errores y recuperación (peso 2).
- 05-10 · Móvil (peso 2).
- 05-11 · Seguridad (peso 2).
- 05-12 · E2E autenticadas (peso 2).

Siguiente acción: Comparar archivos de #142 con main; recuperar solo diferencias necesarias y probar lectura y POST entre dos organizaciones.

Condición de 100%: completar y vincular evidencias de cada requisito y puertas generales (build, TypeScript, regresión, permisos, datos, migraciones/reversión cuando aplique, E2E crítico real y compatibilidad móvil), en SHA exacta conciliada. No basta una interfaz o prueba sintética.

### 06 · Gestión empleados

Último punto completado: Main tiene ciclo de vida y políticas; #144 contiene evidencia histórica, no certificación de este árbol.

Referencia: PR #144; fuente actual `lib/company-departures-server.ts`. Commit actual de referencia: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`; rama de este ciclo arriba. Las SHA/ramas exactas de los PR fuente constan en `github-snapshot.json`.

Desarrollo: N/D. QA: N/D. Preparación: N/D. Restante: N/D. Actividades completas aceptadas: N/D. Pruebas aprobadas/fallidas/no ejecutadas del módulo completo: N/D; resultados concretos del ciclo están en `evidence-20261023.json`.

Requisitos por certificar: 14; peso 34. No todos requieren código nuevo.

- 06-01 · Altas (peso 2).
- 06-02 · Bajas (peso 2).
- 06-03 · Reactivaciones (peso 3).
- 06-04 · Motivos (peso 2).
- 06-05 · Historial administrativo (peso 2).
- 06-06 · Permisos heredados (peso 3).
- 06-07 · Protección último propietario (peso 3).
- 06-08 · Reasignaciones (peso 2).
- 06-09 · Cupos (peso 2).
- 06-10 · Auditoría (peso 3).
- 06-11 · Aislamiento multiempresa (peso 3).
- 06-12 · Permisos al reactivar (peso 3).
- 06-13 · Compilación (peso 2).
- 06-14 · E2E (peso 2).

Siguiente acción: Conciliar RPC y migraciones de #144 frente a main; ejecutar concurrencia y baja/reactivación navegador a API a QA con dos empresas.

Condición de 100%: completar y vincular evidencias de cada requisito y puertas generales (build, TypeScript, regresión, permisos, datos, migraciones/reversión cuando aplique, E2E crítico real y compatibilidad móvil), en SHA exacta conciliada. No basta una interfaz o prueba sintética.

### 07 · Soporte avisos y BI

Último punto completado: Main tiene servicios y pruebas SQL. Zona #76 conserva 239 rutas de archivo ausentes; presencia no demuestra incremento faltante ni compatibilidad.

Referencia: PR #76; fuente actual `lib/business-intelligence`. Commit actual de referencia: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`; rama de este ciclo arriba. Las SHA/ramas exactas de los PR fuente constan en `github-snapshot.json`.

Desarrollo: N/D. QA: N/D. Preparación: N/D. Restante: N/D. Actividades completas aceptadas: N/D. Pruebas aprobadas/fallidas/no ejecutadas del módulo completo: N/D; resultados concretos del ciclo están en `evidence-20261023.json`.

Requisitos por certificar: 23; peso 53. No todos requieren código nuevo.

- 07-01 · Tickets (peso 2).
- 07-02 · Seguimiento (peso 2).
- 07-03 · Capturas privadas (peso 3).
- 07-04 · Adjuntos privados (peso 3).
- 07-05 · Módulos afectados (peso 2).
- 07-06 · Bandeja operativa (peso 3).
- 07-07 · SLA (peso 2).
- 07-08 · Preferencias comunicaciones (peso 2).
- 07-09 · Cola envío (peso 2).
- 07-10 · Plantillas (peso 2).
- 07-11 · Límites (peso 2).
- 07-12 · Deduplicación (peso 3).
- 07-13 · Protección información (peso 2).
- 07-14 · Pruebas sin envío (peso 2).
- 07-15 · Activación controlada proveedor (peso 3).
- 07-16 · Dashboard empresarial (peso 2).
- 07-17 · Indicadores académicos (peso 2).
- 07-18 · Indicadores operativos (peso 2).
- 07-19 · Métricas verificables (peso 2).
- 07-20 · Protección organización (peso 3).
- 07-21 · Actualización datos (peso 2).
- 07-22 · Validar permisos (peso 3).
- 07-23 · Conciliar Zona con main sin sobrescribir (peso 2).

Siguiente acción: Clasificar las 239 rutas de Zona por reemplazadas, faltantes o descartadas y portar primero soporte con sus dependencias; jamás fusionar todo el árbol antiguo.

Condición de 100%: completar y vincular evidencias de cada requisito y puertas generales (build, TypeScript, regresión, permisos, datos, migraciones/reversión cuando aplique, E2E crítico real y compatibilidad móvil), en SHA exacta conciliada. No basta una interfaz o prueba sintética.

### 08 · Pagos USD

Último punto completado: Main ya tiene implementación MXN/USD mensual con referencia autorizada documentada; #214 es otra rama divergente, no se integra ciegamente.

Referencia: PR #214; fuente actual `lib/billing-currency.ts`. Commit actual de referencia: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`; rama de este ciclo arriba. Las SHA/ramas exactas de los PR fuente constan en `github-snapshot.json`.

Desarrollo: N/D. QA: N/D. Preparación: N/D. Restante: N/D. Actividades completas aceptadas: N/D. Pruebas aprobadas/fallidas/no ejecutadas del módulo completo: N/D; resultados concretos del ciclo están en `evidence-20261023.json`.

Requisitos por certificar: 13; peso 33. No todos requieren código nuevo.

- 08-01 · MXN predeterminado (peso 2).
- 08-02 · Selección USD (peso 2).
- 08-03 · Importes exactos (peso 2).
- 08-04 · Price IDs (peso 3).
- 08-05 · Stripe Checkout (peso 3).
- 08-06 · Webhooks (peso 3).
- 08-07 · Impuestos e IVA (peso 3).
- 08-08 · CFDI (peso 3).
- 08-09 · Conciliación multimoneda (peso 2).
- 08-10 · Cancelaciones (peso 2).
- 08-11 · Devoluciones (peso 2).
- 08-12 · Stripe Test (peso 3).
- 08-13 · Stripe Live intacto (peso 3).

Siguiente acción: Validar precios y fiscalidad vigentes con propietario; usar solo cuenta Stripe Test identificada para checkout webhook cancelación y devolución.

Condición de 100%: completar y vincular evidencias de cada requisito y puertas generales (build, TypeScript, regresión, permisos, datos, migraciones/reversión cuando aplique, E2E crítico real y compatibilidad móvil), en SHA exacta conciliada. No basta una interfaz o prueba sintética.

### 09 · SkillProof y Career GPS

Último punto completado: Main usa motor y pantallas diferentes de lib/future-modules de #202; no se duplicó el motor.

Referencia: PR #202; fuente actual `lib/differentiators-core.mjs`. Commit actual de referencia: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`; rama de este ciclo arriba. Las SHA/ramas exactas de los PR fuente constan en `github-snapshot.json`.

Desarrollo: N/D. QA: N/D. Preparación: N/D. Restante: N/D. Actividades completas aceptadas: N/D. Pruebas aprobadas/fallidas/no ejecutadas del módulo completo: N/D; resultados concretos del ciclo están en `evidence-20261023.json`.

Requisitos por certificar: 17; peso 38. No todos requieren código nuevo.

- 09-01 · Evidencias verificables (peso 2).
- 09-02 · Revisión humana (peso 2).
- 09-03 · Duplicados (peso 3).
- 09-04 · Multiempresa (peso 3).
- 09-05 · Historial (peso 2).
- 09-06 · Revocación (peso 3).
- 09-07 · APIs seguras (peso 2).
- 09-08 · Interfaz (peso 2).
- 09-09 · Persistencia (peso 2).
- 09-10 · Diagnóstico habilidades (peso 2).
- 09-11 · Brechas (peso 2).
- 09-12 · Recomendaciones formativas (peso 3).
- 09-13 · Rutas crecimiento (peso 2).
- 09-14 · Explicar resultados (peso 2).
- 09-15 · Competencias verificadas (peso 2).
- 09-16 · Dashboard (peso 2).
- 09-17 · No certificados simulados ni decisiones laborales automáticas (peso 2).

Siguiente acción: Trazar evidencia a persistencia y revisión/revocación, comprobar dos empresas y probar panel y recomendaciones con sesión QA real.

Condición de 100%: completar y vincular evidencias de cada requisito y puertas generales (build, TypeScript, regresión, permisos, datos, migraciones/reversión cuando aplique, E2E crítico real y compatibilidad móvil), en SHA exacta conciliada. No basta una interfaz o prueba sintética.

### 10 · Importación masiva

Último punto completado: Existe importación y staging/RPC en main. Corregida ambigüedad de columnas; no se añadió el preview puro duplicado de #202.

Referencia: PR #202; fuente actual `lib/team-import.ts`. Commit actual de referencia: `69b8e9d33b207bd7696e0c4ab3742668a513eae1`; rama de este ciclo arriba. Las SHA/ramas exactas de los PR fuente constan en `github-snapshot.json`.

Desarrollo: N/D. QA: N/D. Preparación: N/D. Restante: N/D. Actividades completas aceptadas: N/D. Pruebas aprobadas/fallidas/no ejecutadas del módulo completo: N/D; resultados concretos del ciclo están en `evidence-20261023.json`.

Requisitos por certificar: 14; peso 37. No todos requieren código nuevo.

- 10-01 · Excel CSV (peso 2).
- 10-02 · Validar columnas (peso 2).
- 10-03 · Duplicados (peso 3).
- 10-04 · Prevenir fórmulas peligrosas (peso 3).
- 10-05 · Vista previa (peso 2).
- 10-06 · Validar empresa (peso 2).
- 10-07 · Validar roles (peso 3).
- 10-08 · Escritura transaccional (peso 3).
- 10-09 · Registro errores (peso 2).
- 10-10 · Reintentos controlados (peso 3).
- 10-11 · RLS (peso 3).
- 10-12 · Auditoría (peso 3).
- 10-13 · Confirmación resultados (peso 3).
- 10-14 · Pruebas multiempresa (peso 3).

Siguiente acción: Ejecutar CSV y XLSX por HTTP con dos empresas, roles no permitidos, duplicados, error transaccional y replay; verificar auditoría y resultados sin enviar correos.

Condición de 100%: completar y vincular evidencias de cada requisito y puertas generales (build, TypeScript, regresión, permisos, datos, migraciones/reversión cuando aplique, E2E crítico real y compatibilidad móvil), en SHA exacta conciliada. No basta una interfaz o prueba sintética.

## Bloqueos y dependencia del propietario

- Sesiones reales de dos empresas y roles QA no están configuradas en este ejecutor; no se leyeron ni reutilizaron secretos productivos. Crear o facilitar acceso **exclusivamente QA** para verificar navegador → API → Supabase.
- Android: no SDK Android 36 ni adb/dispositivo físico disponibles en este ejecutor; no hay clave de firma release configurada. Se requiere entorno de compilación, firma autorizada y evidencia física, incluidos TalkBack y permisos.
- Push: faltan configuración/validación de FCM/APNs y dispositivos; no se activaron proveedores.
- Stripe: el conector solo ofrece una cuenta Live; conectar o facilitar un entorno Test, confirmar Price IDs y criterios fiscales/CFDI y conciliación. No se necesita modificar Live para ejecutar las pruebas pendientes.
- Integración #76: trabajo técnico pendiente, no una nueva solicitud de autorización. No hacer merge conflictivo ni sobrescribir código actual.
- Revisión de lector de pantalla y aceptación de referencia visual siguen pendientes.

## Reversión

No hay migraciones ni escrituras remotas persistentes de este ciclo. La prueba real de QA insertó datos sintéticos y revirtió todo por excepción controlada, con limpieza confirmada. Revertir únicamente los commits de este lote en una rama conciliada; conservar los commits de otros desarrolladores. Retirar el lote antes del despliegue no afecta producción. No habilitar la descarga sin archivo verificado y autorización comercial.

## Reanudar

1. Leer este checkpoint y `evidence-20261023.json`; `git fetch origin`, comprobar main y HEAD, `git status --short`.
2. Continuar desde la clasificación de rutas exclusivas de Zona #76: `git diff --name-only --diff-filter=A origin/main origin/release/zona-de-abordaje-20261013`. Conciliar primero soporte y avisos con las implementaciones actuales y sus dependencias; conservar este lote.
3. Ejecutar QA real de los incrementos con roles/empresas y cerrar la matriz, sin reenviar correos ni tocar Live. No repetir las pruebas de este código salvo que cambie su alcance o SHA.
4. Incorporar a la única Zona únicamente el candidato conciliado y verificado; todavía no autoriza producción.

Artefactos completos y configuraciones de reproducción: `/workspace/garciloga-evidence/`. Evidencia sintética explícita. Ninguna tarea queda trabajando en segundo plano al finalizar el ciclo.

Cierre del ciclo: suite Node 1,138/1,138; navegador sintético 180/180; PostgreSQL QA 35/35 con rollback. Revisión React del alcance PASS. La rama no tiene despliegues Vercel. Estas baterías no se suman para inventar un porcentaje global.
