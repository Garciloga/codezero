# Orbit X — continuación del 28 de octubre de 2026

Rama: `feat/orbit-x-integral-20261028`. PR: [#284](https://github.com/Garciloga/codezero/pull/284).
Base de esta continuación: `14163b6de962255c8f0bd3dbfc1064f4a30789a9`.
Main consultado: `59387850a9ace2fa2a8c97e5a95df7294fa77a31`, sin cambios respecto al corte inicial.
SHA de código: `0b9b96d98007314b728ede92ffd403220a87ca21`.
Estado: candidato DRAFT; sin merge, deploy, cambios remotos de Supabase, Stripe o APK pública.

## Cambios implementados

| Área | Comportamiento del candidato | Fuentes reutilizadas |
|---|---|---|
| Tipografía | El token global de titulares usa Outfit; lectura y controles mantienen Inter. El logo conserva sus contornos SVG sin cambios | VIVO_CSS_VARIABLES y las fuentes locales ya declaradas |
| Analítica personal | Distribución circular, barras y barras apiladas del estado actual de asignaciones; leyenda seleccionable por teclado/tacto | HomeInsights y sus asignaciones/pendientes canónicos |
| Tendencias | La comparación a 90 días se presenta con su componente actual y se identifica como evidencia de aprendizaje simulado revisada por personas | ReviewedComparison y reviewedLearningComparison; no se crea otro comparador de competencias |
| Filtros | Periodo, competencia, equipo propio y programa/puesto asignado; cambiar alcance es un formulario separado y limpia los filtros personales | Filtrado canónico de loadHomeInsights en modo self |
| Movilidad | Objetivos del perfil actual, brechas observadas y evidencia insuficiente como categoría separada; sin puntuación de idoneidad | Niveles y objetivos del modelo canónico |
| Informes | GET `/analytics/export`: CSV personal con cabeceras privadas, validación de filtros y protección contra fórmulas de hoja de cálculo | Sesión de accountNavigation, RLS de loadHomeInsights y disponibilidad de fuentes |
| Comparador Prisma | Resumen descriptivo, barras pareadas con escala por indicador, tabla completa y filtros de nodos conocidos con paginación | DTO redactado, validComparison, comparisonPage y métricas simuladas existentes |
| Laboratorio | Panel legado y panel sellado con tarjetas, barras solo para valores publicados, dirección protegida por cohorte y estados de supresión | Contratos y servicios empresariales actuales; sin calcular nuevos agregados |
| Gestión corporativa | Cuatro áreas navegables para empresas ficticias, escenarios, simulaciones de equipo y entregables/revisión | Misma función changeKind; sin cambios a POST, CAS, idempotencia, revisión o publicación |
| Liderazgo | Progreso propio separado de gestión, equipos autorizados y jerarquía plegable con alternativa completa en lista | LeaderDashboardData y leadershipProgress, sin nuevas consultas o permisos |

## Seguridad y semántica

- Las gráficas de actividades son una proyección del snapshot existente. Si las listas no concuerdan con los recuentos, no se inventa una distribución por competencia.
- Sin asignaciones no se dibuja una circular con denominador cero. Las lecturas ausentes no se presentan como cero y la falta de evidencia no se transforma en brecha.
- Los filtros de equipo/programa son PERSONALES: nunca convierten esta pantalla en una comparación de compañeros. El contrato corporativo no acepta esa segmentación y se rechaza antes de leer datos.
- La exportación no acepta `user_id`, organizaciones arbitrarias ni filtros duplicados. El actor se deriva de su sesión activa; el adaptador escoge explícitamente su fila. Una fuente parcial produce 503 y no un CSV aparentemente completo.
- El CSV contiene resumen personal y competencias, no justificaciones, árboles, decisiones privadas ni evidencia cruda de Prisma. Se neutralizan fórmulas y se escapan comillas/control de líneas.
- Prisma conserva el redactor del servidor. Los filtros del comparador no crean nodos ni revelan ramas futuras; `reasonChanged` continúa siendo un indicador sin texto privado.
- El panel sellado no muestra ni reconstruye denominadores. Rechaza campos extra, precisión falsa, estados inconsistentes y tendencias sobre una celda suprimida. Mantiene el contrato de cohortes mensuales y porcentajes en tramos de diez puntos.
- El esquema jerárquico solo ordena filas ya autorizadas. Las referencias a superiores no visibles no generan personas nuevas. Los ciclos y límites de profundidad se marcan y no eliminan personas de la alternativa en lista.
- La configuración de visibilidad entre compañeros, los lectores canónicos, RLS y las reglas de autorización no se modifican.

## Evidencia de validación

- **144 pruebas Node dirigidas PASS; 0 FAIL; 0 SKIP**. Log: `continuation-tests.log`.
- **19 comprobaciones aisladas de React SSR y adaptadores de servidor PASS**, incluidos estados denegados, supresiones y exportación propia. Registro: `continuation-ssr.json`.
- **Sintaxis TS/TSX e imports relativos PASS**: `continuation-source-checks.json`. Este control no sustituye TypeScript ni Next build.
- **165 referencias a clases CSS Modules comprobadas**, sin clases faltantes, en nueve componentes TSX modificados.
- `git diff --check`: PASS.
- Los fallos iniciales al ejecutar pruebas locales se debieron a archivos de soporte no materializados y a mocks del ejecutor SSR. Se corrigió el entorno de pruebas y se repitió la batería; no se atribuyen esos fallos a la lógica del producto ni se omiten del relato de validación.

La fixture `continuation-preview.html` se genera con React real y los componentes del candidato, con dependencias de Next/localización/servidor sustituidas para inspección. Usa datos de prueba explícitamente rotulados. No acredita navegador, hidratación, sesiones reales ni datos de clientes.

## CI y comprobaciones pendientes

Se inspeccionaron los runs del corte anterior `14163b6`: CodeZero CI `40708703879`, Security `40708703813` y Release certification `40708703816` están en FAILURE. Los jobs consultados tienen `steps=[]` y `runner_name` vacío: estos metadatos no prueban un fallo de tests o compilación del código ni permiten determinar la causa. No se cuenta CI como PASS.

Next build y TypeScript integral siguen **NO EJECUTADOS / BLOCKED** por falta de dependencias locales del proyecto y el 403 del registro observado en el corte inicial. No se ha reintentado ni atribuido un build al código nuevo.

Capturas/hidratación siguen **BLOCKED** por ausencia de Chromium y el 403 del CDN observado. No hay capturas nuevas verificadas. Android permanece sin compilación y sin prueba en dispositivo; no se altera la APK pública. No se ejecuta SQL, Auth o RLS contra servicios remotos.

## Avance y pendientes

**38% de checkpoints verificados: 19/50.** El denominador de `tasks.json` se conserva. Los checkpoints OX-32, OX-38, OX-39 y OX-43 pasan de abiertos/parciales a implementación verificada por las pruebas indicadas. Esto no certifica producción ni todas las fases.

Pendientes principales: contrato seguro de mapa corporativo por competencias y filtros de grupos; informes avanzados por equipo; consolidación de CSS global heredado; navegación/hidratación y contraste en navegador integrado; build/TypeScript integral; APK y validación nativa. Las mejoras parciales en tipografía, filtros e informes no se suman como checkpoints completos.

La reversión de esta continuación consiste en revertir sus commits; no hay migraciones, cambios de datos remotos, pagos ni publicación móvil que revertir.
