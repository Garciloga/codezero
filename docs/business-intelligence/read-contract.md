# Garciloga · Frente 9 · Contrato de lectura de Business Intelligence

**Estado (16 octubre 2026):** implementación en la rama workstream/business-intelligence; SIN merge, SIN deploy, SIN migraciones ejecutadas.

## Separación de dominios y procedencia

- Las tablas fuente y sus reglas pertenecen a Identidad, RH, CRM, Support y Billing. Este dominio **no** las altera ni utiliza cuentas de servicio para leerlas.
- La fuente productiva futura es exclusivamente la vista `public.organization_bi_daily_v1`, consultada por el cliente **del usuario autenticado** (no clave service-role). Se requiere `GARCILOGA_BI_APPROVED_VIEW=1` **solo después** de desplegar, auditar y aprobar la vista; antes de ello la consulta real devuelve 503 y nunca sustituye datos reales por ficticios.
- El modo `simulated` expone un conjunto determinista y visiblemente etiquetado de valores ficticios. La fuente de cada exportación también se incluye como columna. No confundir demo con información real.
- Acceso: perfil activo con membresía activa y rol **owner/admin** de la misma organización. Los usuarios de otras organizaciones, aprendices y supervisores reciben 404. La selección de un ID organizacional arbitrario nunca concede acceso.
- La vista debe ser `security_invoker=true` para preservar RLS. Revisar también el rol y la separación de datos dentro de la política de la tabla agregada.
- NO cargar nombres, emails, empleados individuales, tickets con contenido ni identidades: solo cifras diarias no negativas e identificadores de segmento acordados.

## Contrato v1 (sólo lectura)

**Separación de datos reales y simulación:** el contrato de lectura SQL público v1 contiene exclusivamente un segmento técnico `overall` por (organización, día, medida). Esta restricción se aplica mediante CHECK en la tabla, por lo que una llamada PostgREST directa no puede recuperar cohortes pequeñas que el frontend oculte. La interfaz simulada puede mostrar `segment_a`/`segment_b`; los segmentos reales requieren una futura fuente y política BI distinta, aprobada y probada contra bypass por Data API.

Cada fila debe contener `organization_id UUID`, `day DATE` (UTC, ISO), `segment TEXT` (minúsculas alfanuméricas, guiones, guión bajo, hasta 32 caracteres), `metric TEXT` del catálogo, `value BIGINT` entero >= 0. PK lógica: (organization_id,day,segment,metric). En SQL público v1 `segment='overall'` siempre; el productor debe reportar un único valor total certificado por indicador y día. Para futuras fuentes segmentadas, los segmentos deberán ser **mutuamente excluyentes** por indicador y día; de lo contrario habría doble conteo. No incluir fila cuando la fuente no dispone de un dato: no inventar ceros.

| Medida | Semántica | Agregación en período |
|---|---|---|
| daily_active_users | Usuarios distintos con al menos una interacción el día | Último día observado |
| registered_users | Usuarios registrados en la organización | Último día observado |
| activity_events | Eventos registrados por instrumentación autorizada | Suma |
| active_customers | Cuentas de clientes activas según CRM | Último día observado |
| active_employees | Personas activas según RH | Último día observado |
| tickets_created / tickets_resolved | Tickets creados/resueltos en el día | Suma |
| revenue_cents | Ingresos confirmados por Billing, en centavos MXN, no proyecciones | Suma |
| paid_subscriptions | Suscripciones de pago activas | Último día observado |

Las métricas de flujo sólo producen un total si existe cobertura explícita **para cada día y para todos los segmentos observados de ese indicador**; lo ausente no significa cero. Las métricas de corte usan el día más reciente cuya cobertura por segmento sea completa. La interfaz y los reportes ejecutivos incluyen días de cobertura y fecha de observación. Los segmentos esperados que nunca aparecen en el dataset no son inferibles: su completitud debe certificarla el productor. `overall` no es una sumatoria inventada en BI: debe proceder de un dato previamente validado por el módulo propietario.

La adopción diaria se calcula como `daily_active_users / registered_users * 100` únicamente si ambos valores existen en el **mismo día**, con denominador positivo. No es una medición de usuarios únicos en el período. Los valores monetarios vienen preparados por Billing: BI no calcula impuestos, pagos ni prorrateos. Las comparaciones usan ventanas de igual duración, con días UTC inclusivos y sin rellenar huecos.

## Diseño SQL bajo revisión (no ejecutado)

La propuesta SQL vigente es exclusivamente [`schema-review.sql`](./schema-review.sql), acompañada por [`qa-preflight.md`](./qa-preflight.md). El ejemplo preliminar anterior queda sustituido para evitar un contrato RLS discrepante. La propuesta exige organización activa, membresía activa owner/admin, perfil activo, vista `security_invoker`, privilegios de sólo lectura para `authenticated`, e impide valores superiores al límite entero seguro de JavaScript. **No se ha aplicado a QA ni a producción.**

**Pendiente en el frente de origen:** productores/adaptadores publicar agregados previamente validados en la tabla BI, sin exponer PII. Es responsabilidad de los módulos propietarios la exactitud y el significado de cada valor. La ingestión debe ser transaccional e idempotente mediante upsert con clave compuesta, sin sobrescribir conteos de días históricamente cerrados sin registro de corrección.

**Validación requerida antes de marcar producción:**
1. Ejecutar pruebas RLS autenticadas A vs. B, sin rol, rol learner, y propietario en QA; probar consulta directa a tabla y a vista.
2. Contrastar muestras por indicador con resultados conocidos de los productores; comprobar reconciliación de centavos con reportes confirmados de Billing, sin reimplementar reglas.
3. Probar lagunas, correcciones históricas, cambios de zona horaria y consultas de 180 días/30,000 observaciones; revisar EXPLAIN ANALYZE e índices.
4. Definir retención, supresión de cohortes pequeñas y autorización granular por perfil antes de habilitar segmentos sensibles.
5. Verificar Node tests, TypeScript, build Next 16 y descarga real de CSV/XLSX desde una sesión QA. Ninguna prueba puede ejecutarse en producción sin autorización.

## Puntos de entrada

- Página protegida: `/bi/{organizationId}?mode=simulated`
- Modo real: `?mode=live` (503 hasta autorización y disponibilidad de vista).
- Exportación (GET protegida): `/api/bi/{organizationId}/export?from=YYYY-MM-DD&to=YYYY-MM-DD&segment=all&mode=simulated&format=csv|xlsx`
- Rango máximo: 180 días; incluye la ventana anterior idéntica. Límites: 30 mil filas por consulta, 1,000 por página de PostgREST.
- `Cache-Control: private, no-store` para exportaciones; no existe almacenamiento compartido de datos de clientes.

## Checkpoint técnico

El conjunto de pruebas puras está en `tests/business-intelligence.test.mjs` y `tests/business-intelligence-export.test.mjs`. Se ejecuta con `node --test tests/business-intelligence*.test.mjs` o desde el script `npm test` existente. El trabajo se conserva exclusivamente en esta rama, sin alterar configuraciones ni archivos de otros frentes.

## Exportaciones ejecutivas

El parámetro `scope=summary` produce una fila por indicador y compara dos ventanas iguales, incluyendo unidad, fuente, días observados/esperados y fecha de última observación. `scope=detail` exporta exclusivamente observaciones autorizadas en la selección actual. Ambos modos soportan CSV y XLSX y están sujetos a los mismos permisos. Parámetros repetidos se rechazan, no se decide arbitrariamente cuál prevalece. Se rechazan conteos de usuarios activos mayores que los registrados si ambos están disponibles para un mismo día/segmento.

## Validación de transporte e información ausente (16 octubre 2026)

La lectura real utiliza un transportador de páginas con límite explícito. Un valor `NULL`, cadena vacía, flotante, negativo, notación exponencial o `bigint` superior a `Number.MAX_SAFE_INTEGER` provoca error, **nunca conversión implícita a cero**. Se aborta toda la lectura al detectar filas de otra organización, páginas malformadas, exceso de filas o fallo del origen. La exportación ejecutiva escribe `Sin datos` cuando una métrica o comparación no está disponible, en lugar de un cero engañoso.

**Evidencia ejecutada localmente:** pruebas aisladas de lectura (5/5) mediante Node.js 22, confirmando SHA de los archivos del repositorio. XLSX generado por el exportador exacto del repositorio comprobado mediante `unzip -t`, hojas y valores de resumen/detalle. Estas validaciones **no sustituyen** las pruebas completas del proyecto, el build de Next.js ni RLS sobre Supabase QA.

## Compuertas de privacidad y entrega (16 octubre 2026)

El acceso real segmentado exige aprobación explícita tanto de funcionalidad como de **cada organización**; las variables BI de lectura son `GARCILOGA_BI_SEGMENTS_APPROVED=1` y `GARCILOGA_BI_SEGMENT_ORG_ALLOWLIST=uuid1,uuid2`. Su presencia por sí sola no valida RLS, y la estructura SQL v1 solamente acepta `overall`. El resumen real de la organización no entrega observaciones ni desgloses segmentados al cliente mientras falte aprobación, y la descarga de detalle real responde 403. La vista SQL de datos reales sigue desactivada hasta completar verificaciones de seguridad, datos y calidad.

## Integridad aritmética y exportación exacta

El reporte rechaza mezclas de `overall` y segmentos (no sumar totales ya agregados a sus componentes) y registros fuera de la ventana presente/anterior. Las cifras de centavos MXN se formatean en el tablero mediante aritmética entera exacta (`BigInt`). CSV distingue cambios porcentuales negativos numéricos de texto potencialmente interpretable como fórmula. XLSX guarda enteros con más de 15 dígitos como celdas de texto para evitar el redondeo silencioso de Excel. Estas protecciones complementan —no reemplazan— la certificación de métricas por los módulos productores.

## Contrato del endpoint de exportación HTTP

La ruta `/api/bi/{organizationId}/export` delega en `lib/business-intelligence/http-export.mjs`, un manejador comprobable que recibe la función de lectura protegida del servidor. `format=csv|xlsx` es obligatorio, `scope=summary|detail` admite resumen por defecto y `from`, `to`, `segment`, `mode` utilizan las mismas reglas estrictas que el tablero. Las claves de consulta repetidas se rechazan. El detalle real exige aprobación por organización; el resumen requiere siempre autorización del servidor.

Respuestas esperadas: 200 archivo; 400 parámetros inválidos o duplicados; 403 detalle real no autorizado; 404 organización no autorizada o ausente; 413 límite de filas excedido; 503 fuentes inhabilitadas o errores de contrato/datos. Los errores no exponen identidades, SQL ni datos de negocio. Todas las respuestas se marcan privadas y no almacenables en caché. Una respuesta 200 no acredita por sí misma que la fuente SQL haya pasado pruebas RLS.

La versión gráfica incorpora una tabla de tendencia diaria accesible con el indicador seleccionado, sin descargar ni exponer las observaciones detalladas del servidor.

## Comparabilidad de períodos y semántica monetaria (v1)

Una métrica de corte (usuarios, empleados, clientes, suscripciones) **no debe mostrar una variación porcentual** si su observación más reciente no corresponde al último día del período actual o anterior. El motor conserva los valores disponibles, pero marca la variación como `No comparable` con una causa: `missing_current`, `missing_previous`, `stale_current`, `stale_previous`, `zero_baseline` o `valid`. Los flujos sólo tienen porcentaje cuando ambos totales están completos y la base anterior es distinta de cero. La respuesta tipada incluye cobertura y última observación en **ambos períodos**.

Los reportes ejecutivos CSV/XLSX ofrecen **17 columnas**, con cobertura/fecha anterior y estado de comparación añadidos a las trece existentes. Los números crudos `revenue_cents` se exportan en centavos exactos (`MXN_cents`); exclusivamente en la interfaz se presentan como pesos (`MXN`), dividiendo mediante aritmética entera. No convertir el entero exportado a pesos una segunda vez dentro de BI.

## Precisión y estados de comparación (16 octubre 2026)

El cambio porcentual se calcula a partir de enteros seguros con aritmética `BigInt` y se redondea a 0.1 puntos porcentuales, sin usar divisiones en coma flotante para el cociente intermedio. Si los datos son válidos pero el porcentaje redondeado excede la representación segura, BI devuelve `changePct=null` y estado `unsafe_ratio`; no sustituye el porcentaje por cero ni altera las métricas monetarias originales. Otros estados de no comparabilidad siguen siendo: `missing_current`, `missing_previous`, `stale_current`, `stale_previous`, `zero_baseline`.

La calidad `availableMeasures` informa indicadores que contienen valores, mientras que `comparableMeasures` informa cuántos tienen una variación interperíodo calculable. Ambas cuentan métricas de la organización seleccionada, no un porcentaje de preparación del producto.

## Integridad del transporte de lectura BI

La fuente real lee `organization_bi_daily_v1` con sesión autenticada, filtro explícito de organización y de fechas, orden estable del servidor y `select(...,{count:'exact'})`. El lector requiere conteos exactos y consistentes en cada página, por lo que un límite de filas menor al solicitado no se interpreta como fin del conjunto. Falta de conteo, solapamientos, filas duplicadas, retrocesos de fecha, variación del conteo y páginas vacías prematuras hacen fallar todo el reporte. El límite operativo actual es **30,000 filas y 96 consultas de paginación**.

El conteo evita truncamiento silencioso, pero no crea una transacción snapshot entre solicitudes HTTP. La revisión de QA deberá verificar coste del conteo exacto bajo RLS y cómo se asegura que los agregados publicados no cambien durante la lectura de una serie.

## Alineamiento de cohortes de adopción y defensa del contexto de organización

Para calcular adopción agregada de datos segmentados, `daily_active_users` y `registered_users` deben informar las mismas cohortes presentes en el **mismo día**. Una discrepancia convierte el indicador en `Sin datos`, aunque ambos totales numéricos existan. Si una cohorte reporta activos superiores a registrados, todo el reporte falla por violación de contrato. El cociente se redondea a una décima con aritmética `BigInt`. Este control ya está vigente para el motor simulado y la futura fuente segmentada; la fuente real pública v1 continúa limitada a `overall`.

El servidor vuelve a comprobar que el `companyContext` autorizado corresponda al UUID solicitado y que el rol real sea `owner` o `admin`. La verificación complementa, pero no suplanta, la autenticación, la membresía activa comprobada por `companyContext` ni las políticas RLS en la base de datos.

## Reglas adicionales de ingestión y exportación

Los conteos de adopción deben ser coherentes también cuando `registered_users=0`: un numerador positivo es un error de contrato, mientras que 0/0 no proporciona una tasa calculable. Los exportadores rechazan números no finitos o enteros no seguros en lugar de convertirlos silenciosamente a texto numérico potencialmente alterado. El texto incluido en XLSX se sanea para XML 1.0.

Las UUID de tenant mantienen comparación canónica insensible a mayúsculas entre la ruta autenticada y los registros `PostgREST`, pero se verifica siempre la estructura completa del identificador y la pertenencia a la misma organización. Esto no confiere acceso a una organización distinta.

## Exportación de tendencias agregadas (sin migración)

El endpoint autorizado `/api/bi/{organizationId}/export` admite ahora `scope=trend` en CSV y XLSX además de `summary` y `detail`. El archivo de tendencia contiene una fila por fecha UTC del período seleccionado y columnas para las **nueve métricas agregadas**, su unidad original y la adopción diaria. Se incluye la fuente `simulated` o `live`; un dato ausente es `Sin datos`, no cero. La moneda en bruto sigue expresada en `MXN_cents` para evitar redondeos.

`trend` usa `report.trend` (agregados ya seleccionados y autorizados), **nunca `report.observations` ni identificadores individuales**. El servidor sigue autenticando a la organización antes de construir el archivo; en v1, los datos reales proceden exclusivamente del segmento técnico `overall` con control de rol owner/admin y RLS. El permiso extraordinario de descarga de observaciones sólo aplica a `scope=detail`. Las tendencias agregadas ya se presentaban en el tablero; esta función únicamente permite descargar esa misma serie. La fuente real sigue deshabilitada hasta aprobación del modelo QA.

## Unidades explícitas y congruencia del reporte HTTP

La exportación detallada usa un catálogo de unidades validado por indicador. Las cifras `revenue_cents` salen con unidad `MXN_cents`, sin convertirse a pesos implícitamente. CSV y XLSX detallados utilizan exactamente **seis** columnas: fecha UTC, indicador, segmento, valor, unidad y fuente. Una clave de indicador desconocida no se exporta.

Incluso si una implementación futura del cargador devuelve un reporte aparentemente correcto, el endpoint de descarga **no** lo serializa si el ID de tenant, modo real/simulado, fechas del período o segmento seleccionado difieren de la petición autenticada. El resultado es 503 con mensaje genérico, sin detalles de otras organizaciones.

## Cobertura de flujos por período (17 octubre 2026)

Los KPI de *flow* (`activity_events`, `tickets_created`, `tickets_resolved`, `revenue_cents`) sólo admiten total del período cuando existe una fila para **cada día UTC** y cohorte necesaria. `quality.totalFlows` cuenta estos cuatro indicadores; `completeCurrentFlows` y `completePreviousFlows` distinguen la cobertura completa de cada ventana. `incompleteFlows` e `incompletePreviousFlows` explican cuáles presentan huecos.

Los KPI de *snapshot* (`daily_active_users`, `registered_users`, `active_customers`, `active_employees`, `paid_subscriptions`) mantienen semántica de último valor observado, cuyo día efectivo se expone por separado, sin inferir cero en fechas ausentes. La comparabilidad histórica sigue requiriendo snapshots alineados con el cierre de cada ventana.

Estas nuevas cuentas miden **cobertura** del modelo leído, no precisión, conciliación ni porcentaje general de avance del desarrollo.
