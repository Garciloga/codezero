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

Cada fila debe contener `organization_id UUID`, `day DATE` (UTC, ISO), `segment TEXT` (minúsculas alfanuméricas, guiones, guión bajo, hasta 32 caracteres), `metric TEXT` del catálogo, `value BIGINT` entero >= 0. PK lógica: (organization_id,day,segment,metric). Los segmentos deben ser **mutuamente excluyentes** por indicador y día; de lo contrario una suma transversal contaría dos veces. No incluir fila cuando la fuente no dispone de un dato: no inventar ceros.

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

Las métricas de flujo sólo producen un total si existe cobertura explícita **para cada día y para todos los segmentos observados de ese indicador**; lo ausente no significa cero. Las métricas de corte usan el día más reciente cuya cobertura por segmento sea completa. La interfaz y los reportes ejecutivos incluyen días de cobertura y fecha de observación. Los segmentos esperados que nunca aparecen en el dataset no son inferibles: su completitud debe certificarla el productor.

La adopción diaria se calcula como `daily_active_users / registered_users * 100` únicamente si ambos valores existen en el **mismo día**, con denominador positivo. No es una medición de usuarios únicos en el período. Los valores monetarios vienen preparados por Billing: BI no calcula impuestos, pagos ni prorrateos. Las comparaciones usan ventanas de igual duración, con días UTC inclusivos y sin rellenar huecos.

## Ejemplo de DDL para revisión de DBA, no ejecutado

La siguiente propuesta crea objetos **propios de BI**, sin modificar las tablas de los módulos productores. Debe pasar una revisión de seguridad, migraciones e índices en QA antes de habilitar el modo live.

```sql
CREATE TABLE public.bi_daily_metrics_v1 (
  organization_id uuid NOT NULL,
  day date NOT NULL,
  segment text NOT NULL CHECK(segment ~ '^[a-z0-9_-]{1,32}$' AND segment <> 'all'),
  metric text NOT NULL CHECK(metric IN (
    'daily_active_users','registered_users','activity_events','active_customers',
    'active_employees','tickets_created','tickets_resolved','revenue_cents','paid_subscriptions'
  )),
  value bigint NOT NULL CHECK(value >= 0),
  PRIMARY KEY (organization_id, day, segment, metric)
);
ALTER TABLE public.bi_daily_metrics_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bi_daily_metrics_v1 FROM anon, authenticated;
GRANT SELECT ON public.bi_daily_metrics_v1 TO authenticated;
CREATE POLICY bi_read_org_admin_v1 ON public.bi_daily_metrics_v1
 FOR SELECT TO authenticated USING (
  EXISTS (
   SELECT 1 FROM public.organization_memberships m
   JOIN public.profiles p ON p.id=m.user_id
   WHERE m.organization_id=bi_daily_metrics_v1.organization_id
     AND m.user_id=auth.uid() AND m.active=true
     AND m.role IN ('owner','admin') AND p.status='active'
  )
 );
CREATE VIEW public.organization_bi_daily_v1
 WITH (security_invoker=true,security_barrier=true)
 AS SELECT organization_id,day,segment,metric,value
    FROM public.bi_daily_metrics_v1;
GRANT SELECT ON public.organization_bi_daily_v1 TO authenticated;
```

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
