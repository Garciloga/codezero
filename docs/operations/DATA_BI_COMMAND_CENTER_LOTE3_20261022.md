# Lote 3 · Datos, BI y centro de mando · 22 de octubre de 2026

Primero se define la fuente confiable; después se alimenta el panel. Este lote no requiere migración: lee tablas que ya existen en producción.

## 3.1 · DAT-01: mapa de fuentes, responsables, retención, datos personales y permisos

- `docs/data/production-permissions-20261022.json`: foto de los metadatos de producción, sin leer contenido de filas. Para cada una de las 141 relaciones de `public` y `codezero_private` registra:
  - RLS y número de políticas.
  - Permisos de lectura de `anon` y `authenticated`, y de escritura de `authenticated`.
  - Filas visibles realmente como `anon`, contadas dentro de una transacción revertida.
  - Alcance efectivo de escritura de clientes, deducido de las políticas permisivas o restrictivas.
- `lib/data-contract.ts`: clasifica cada relación por dominio, responsable, nivel de datos (sin datos personales / personales / sensibles / financieros), rol (fuente de verdad, derivada, bitácora, catálogo, cola) y retención propuesta. `permissionFindings` convierte permisos y clasificación en hallazgos.
- `docs/data/DATA_INVENTORY_20261022.md`: diccionario completo, resumen por dominio y hallazgos. Se regenera con `node scripts/data-inventory-report.mjs`.

**Resultado en producción:**
- **0 hallazgos críticos:** todas las tablas tienen RLS y no hay relaciones sin clasificar. Sin sesión solo son visibles las 35 FAQ públicas. Ningún cliente puede escribir en catálogos, bitácoras ni finanzas.
- **9 advertencias:** `anon` conserva permiso de lectura sobre tablas con datos personales (`support_tickets`, `support_ticket_messages`, `lesson_progress`, `exam_attempts`, `exercise_attempts`, `project_submissions`, `certificates`, `account_addons`, `support_suggestions`). RLS lo bloquea (0 filas visibles), pero es una sola capa. Se recomienda revocarlo después de probar en QA que ninguna página consulte esas tablas sin sesión; no se revocó en este lote porque una consulta que hoy recibe `[]` pasaría a recibir un error.
- **11 informativos:** `authenticated` conserva permiso de escritura en catálogo y perfiles, pero sus políticas de escritura son solo restrictivas, así que la escritura efectiva está denegada.
- **Escritura de clientes:** solo sobre filas propias (`user_id = auth.uid()`) en 5 tablas: lista de espera, práctica privada, opinión sobre FAQ, sugerencias y preferencias.

`tests/data-contract.test.mjs` (10 pruebas) falla si:
- aparece una tabla nueva sin clasificar;
- una tabla pierde RLS;
- algo que no es catálogo queda visible sin sesión;
- un cliente puede escribir en finanzas, bitácoras o catálogos;
- una métrica del tablero lee una fuente que no está en el inventario.

## 3.2 · Contrato por métrica

`lib/command-center.ts` define 24 indicadores. Cada uno declara definición, fuentes, frescura esperada, panel de origen y si un valor menor es mejor. Reglas:
- Los importes se suman en centavos enteros y nunca se mezclan monedas; Stripe se toma solo en MXN.
- El mes se calcula en hora de México.
- Una fuente caída o sin evidencia se muestra como **«Sin datos»**, nunca como cero. Por ejemplo, Stripe sin una importación terminada aparece como «Sin datos».

## 3.3 · Fuentes conectadas

- **Finanzas:** libro, obligaciones, FinOps, conciliación Stripe y alertas.
- **Clientes:** cuentas, planes de pago, compañías y membresías.
- **Uso:** `platform_usage_daily`.
- **Aprendizaje:** lecciones, certificados y diplomas.
- **Soporte:** tickets.
- **Operación:** cola de trabajos, intentos, entregas de correo y última actualización del BI por compañía.

Cada fuente se consulta por separado, de modo que la falla de una no afecta a las demás.

## 3.4 · Centro de mando del fundador

`/internal/command-center` es solo para el Owner, nunca desde una sesión de soporte, y se enlaza desde el centro interno. Muestra cinco grupos de tarjetas. Cada tarjeta indica su estado (al día, desactualizado, sin datos o consulta directa), si los datos son parciales, notas como vencidas o USD sin tipo de cambio, la definición, las fuentes y la hora del último dato. Incluye una gráfica de ingresos y egresos de seis meses según el libro. Se revisó con datos DEMO a 390 y 1280 px sin desbordamiento.

## Validación

- TypeScript y `next build` correctos.
- 17 pruebas nuevas (10 de contrato de datos y 7 del tablero, incluido el cargador con una fuente caída).
- Suite completa: 771/776; las 5 fallas ya existían en `main`.

## Límites

- Los plazos de retención son propuestas operativas y requieren revisión legal.
- La revocación de permisos `anon` queda pendiente de la prueba en QA.
- La prueba integral autenticada por rol queda para el cierre del roadmap.
- El BI por compañía (`/bi/[organizationId]`) mantiene su propia activación con `GARCILOGA_BI_APPROVED_VIEW`.

## Reversión

Revertir el commit de aplicación. No hay cambios de base de datos.
