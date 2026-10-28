# Garciloga Orbit X — Zona de abordaje

**Implementación por conteo: 76,3% (29/38 entregables de código conectados); seis parciales y tres pendientes.** Verificación histórica: 38% (19/50 checkpoints originales). Son indicadores distintos, sin ponderación por tamaño y sin equivalencia a horas o preparación para producción. Ver [panel Equipos y nuevo seguimiento](TEAMS-20261028.md) e [inventario de implementación](implementation-progress.json). Código: `ea179d941cb653057e4845f772097eabb3dc9742`. PR #284 DRAFT, sin merge/deploy.

## Corte inicial histórico — 30%

Fecha: 28 de octubre de 2026, America/Mexico_City.
Rama: `feat/orbit-x-integral-20261028`.
Base remota: `59387850a9ace2fa2a8c97e5a95df7294fa77a31`.
SHA de código: `a19fe742f4c3749ae333ea0fe956a6edbe35a490`.
Estado: candidato parcial DRAFT. Sin fusión, despliegue ni cambios de datos remotos.

## Estado real de la base

- GitHub confirma #262 CLOSED / merged=true; merge SHA `f15fb1ea20356ed677b99a51cabf52b71e005b0d`. La comparación GitHub confirma que ese commit es ancestro de la base (behind=0). Su descripción histórica OPEN/DRAFT no describe el estado actual.
- `main` contiene la entrega posterior «Release approved Zona: Prisma chapters, laboratory, Experience and Android preview». Se volvió a leer main antes de preparar el candidato y conserva el SHA base.
- PR recientes todavía abiertos: #280, #279, #278, #277, #276, #273, #272, #271 y #268. No se fusionan ni se importan sus ramas. Su reconciliación funcional completa sigue pendiente.
- 363 archivos de páginas/endpoints, 142 componentes TSX, 91 hojas de estilo y 51 archivos Android inventariados en `inventory.json`, con hashes de la base. Es inventario de archivos, no declaración de auditoría funcional completa.
- La clonación Git y npm devuelven 403. Se materializaron archivos concretos del SHA remoto mediante el conector. Los archivos de soporte sin cambios se restauraron exactamente; el commit remoto se construye sobre el árbol completo de main, sin borrar archivos no materializados. El historial Git local parcial no sustituye el SHA remoto.

## Fases y cambios

| Fase | Implementado en este candidato | Reutilizado | Estado y pendiente |
|---|---|---|---|
| 1 | Inventario con hashes; fuentes y rutas localizadas | Main y servicios canónicos | PARTIAL: no se ha probado cada ruta ni reconciliado todos los PR |
| 2 | Superficies Orbit X en CSS Modules; Outfit para nuevos titulares; Inter de lectura; métricas tabulares; acento oscuro desde tokens oficiales | Paleta, logo, apariencia manual y horario existentes | PARTIAL: contraste integrado y consolidación de 91 estilos pendientes |
| 3 | Ocho módulos mediante clasificación de destinos existentes; persistencia por cuenta/empresa; selección más específica; breadcrumbs y navegación contextual | VivoShell, permisos de enlaces, búsqueda, drawer y sidebar compacto | PARTIAL: hidratación, persistencia y navegación táctil no probadas en navegador |
| 4 | Portadas compactas personal, líder/empresa y plataforma; 4 indicadores; accesos y continuidad; contenidos antiguos en disclosures | StudentHomeData, servicios de Inicio y vistas históricas | PARTIAL: falta QA integrada y trasladar definitivamente todo el detalle a módulos |
| 5 | `/analytics` y siete secciones; lectura personal real; BI empresarial solo live; mapa personal con inspector; serie accesible y tabla; filtros personales/empresa/periodo; cabeceras privadas y robots | loadHomeInsights, catálogo/modelo canónico, loadBIReport, EvidencePanel y exportación BI existente | PARTIAL: mapa corporativo, filtros de equipos/posición/programa, gráficos adicionales, movilidad e informes avanzados pendientes |
| 6 | Panel con intentos y capítulos reales; árbol con arrastre, ajuste, minimapa espacial, opciones conocidas plegables e inspector lateral; disposición móvil; ES/EN/PT/FR del árbol | Motor, contratos, campaña, proyección autorizada, historial, comparador, teclado y lista textual | PARTIAL: interacción real y rediseño del comparador/laboratorio pendientes |
| 7 | Resumen separado de progreso propio y gestión; vistas/control histórico conservados | loadLeaderDashboard, TeamPeerVisibilityControl, jerarquías y permisos actuales | PARTIAL: rediseño completo jerárquico y comparativas pendientes |
| 8 | CSS móvil y acceso Prisma en pestañas cuando está habilitado; script de compilación candidata reutilizando variante QA | WebView, insets, lógica de temas, Gradle y workflow Android existentes | BLOCKED APK: faltan Gradle y SDK; no se modifica la APK pública |
| 9 | Pruebas dirigidas, sintaxis, imports, SSR de componentes aislados y documentación | Suites existentes | PARTIAL: TypeScript/build/QA visual integrada pendientes |

## Privacidad y límites de datos

- La nueva Analítica valida cuenta activa en servidor. El alcance empresarial exige membresía owner/admin de esa empresa y vuelve a pasar por `loadBIReport` y `companyContext`; ser Owner de plataforma no concede acceso a datos de otras empresas.
- El BI nuevo fuerza `mode=live`. No utiliza `simulatedRows` ni transforma datos ausentes en métricas ficticias. Conserva las banderas del contrato BI real; sin fuente aprobada muestra «no disponible».
- El contrato empresarial v1 solo permite agregados de toda la organización. El mapa por equipos queda explícitamente restringido; no se crea un agregado ad hoc con umbral arbitrario ni se introducen filtros que permitan inferencias.
- El heatmap nuevo recibe solo la proyección personal autorizada, sin evidencia cruda de compañeros. Reutiliza el requisito canónico de al menos tres evidencias; la ausencia no se presenta como nivel bajo.
- La serie personal describe niveles medios al corte. Como el conjunto de competencias medido puede variar, NO se presenta como crecimiento comparable. Las fechas BI son UTC y se identifican.
- Prisma solo dibuja Journey ya autorizado, vínculos registrados y etiquetas de opciones conocidas. No recibe escenarios completos ni resultados de decisiones futuras. Sus indicadores se identifican como simulados.
- Se conservan RLS, RPC, permisos de servidor, evidencias e historiales. No hay migraciones nuevas ni consultas SQL remotas. Stripe y facturación real no se modifican.

## Validación

| Comprobación | Resultado | Alcance |
|---|---|---|
| Pruebas dirigidas | PASS: 54/54 | Orbit X, HomeDashboard, búsqueda, horario Android, proyección del árbol |
| Sintaxis TS/TSX e imports relativos | PASS | Archivos de código modificados; detalle en source-checks.json |
| Diff whitespace | PASS | git diff --check |
| React SSR | PASS | Inicio, árbol y analítica en fixtures aislados; Next Link y banderas sustituidos; iconos de prueba |
| Compilador TypeScript integral | BLOCKED | Dependencias no instaladas; registro npm 403. Babel no sustituye el typecheck |
| Next build | BLOCKED | Mismo bloqueo de dependencias y snapshot local parcial |
| Capturas y overflow en Chromium | BLOCKED | Ejecutable ausente; descarga CDN 403. No hay capturas verificadas |
| Sesiones HTTP, Auth y RLS reales | NOT RUN | No se accede a datos remotos; no se declara QA multiempresa aprobada |
| APK candidata | BLOCKED | Script validado con bash -n; al ejecutar informa ausencia de Gradle |
| E2E nativo Android | NOT RUN | Sin SDK/dispositivo |

Pruebas ejecutadas:

```sh
node --test tests/orbit-x.test.mjs tests/home-dashboard.test.mjs tests/navigation-search.test.mjs tests/theme-schedule-android.test.mjs app/components/detroid/experience/tree-projection.test.mjs
bash -n scripts/build-orbit-android.sh
```

El test estático de Inicio se actualizó para reconocer la envoltura OrbitTeamHome, manteniendo comprobaciones de denegación/no disponibilidad. No se elimina la validación de datos faltantes.

`preview.html` es una fixture de renderizado React con información de prueba explícitamente rotulada. No es una captura, una aplicación autenticada, ni evidencia de navegación/hidratación. No utiliza datos de clientes. No se incorpora al runtime del producto.

## Avance y reversión

**30% de checkpoints verificados: 15/50**, según `tasks.json`. Es el alcance de este prompt Orbit X, no el avance histórico de Detroid. Partial y blocked no suman. Ninguna fase completa se declara certificada. El código parcial ya preparado es más amplio que esos 15 checkpoints, pero no se cuenta como verificado.

Reversión: revertir los commits de esta rama. No hay migraciones, operaciones de Stripe, cambios de Supabase ni reemplazo de APK que revertir. `vercel.json` mantiene `git.deploymentEnabled=false` en la base. No se habilitan flags ni se dispara una compilación/publicación Android.
