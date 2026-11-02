# Fábrica de Willy — laboratorio de desarrollos ambiciosos

> **ESTADO PERMANENTE: DESARROLLO / NO PUBLICAR.** Esta rama y su pull request son un espacio de incubación, no una versión candidata de lanzamiento.

## Propósito

Mantener módulos, experimentos, servicios, investigaciones y funciones de Garciloga que sean ambiciosos, costosos de validar o que deban madurar antes de incorporarse a la plataforma oficial.

**Regla de entrada:** cuando el propietario diga «mándalo a la Fábrica», «a la Fábrica de Willy» o «ponlo en Fábrica de Willy», tratarlo como orden de trabajar en esta rama `incubator/fabrica-de-willy-20261102` y registrar lo agregado en `docs/fabrica-de-willy/registry.json`. No interpretar la orden como autorización para publicar o fusionar a `main`.

## Primer proyecto incorporado: Nara QA

- Proyecto: **Nara QA — laboratorio autónomo E2E**.
- PR de desarrollo original: [#385](https://github.com/Garciloga/codezero/pull/385) «Nara QA: E2E aislado, regresión completa y pruebas de proveedores».
- La rama de Fábrica fue creada **desde el commit `301ba5f4f10cb02d7c99b0db1fada28815e5b230` del PR #385**, por lo que **incluye una copia del código de Nara QA en ese estado**, no únicamente una referencia documental.
- El PR original **permanece independiente, abierto y en borrador**. Los commits nuevos hechos después en #385 **no llegan automáticamente** a esta rama: deben sincronizarse de forma explícita, revisando conflictos, aislamiento y certificados.
- Estado: **EN DESARROLLO / QA SIN CERTIFICACIÓN INTEGRAL**.
- Pendientes: ejecutor autónomo sin depender de runners de GitHub Actions, credenciales acotadas, Playwright E2E auténtico, cobertura de recorridos críticos, limpieza de fixtures, evidencias por SHA y aislamiento multitenant.
- Las pruebas de contrato y el build READY **no equivalen** a un certificado funcional completo.

## Reglas de seguridad y promoción

1. **No fusionar Fábrica de Willy directamente a `main` ni a producción**. Mantener su PR en estado DRAFT.
2. No ejecutar migraciones, jobs destructivos, cobros reales, campañas reales o escrituras contra clientes/productivo desde esta rama. Usar solamente QA y entornos desechables para pruebas autorizadas.
3. Cada entrada tiene ID, tipo, descripción, estado, ramas/PR de origen, pruebas necesarias y criterios de salida. No declarar `COMPLETED` o `CERTIFIED` sin evidencia reproducible.
4. Nuevas ideas y módulos se implementan en esta rama o en ramas subordinadas y se registran aquí, **sin eliminar el desarrollo ya incubado**.
5. Cuando un módulo madure, extraerlo a un **PR pequeño e independiente** con sus propias pruebas y aprobación de integración; actualizar el registro a `PROMOTED` únicamente después de verificar el merge. No arrastrar el resto de Fábrica.
6. Si este PR queda desactualizado frente a `main`, sincronizar únicamente mediante revisión explícita; evitar merges automáticos que cambien los límites del entorno o pasen capacidades experimentales a producción.
7. Cualquier cambio que afecte a credenciales, facturación o acceso multiempresa debe revisarse antes de correr tests que escriban datos.

## Estado e inventario

El registro estructurado vive en [registry.json](./registry.json).

- `BACKLOG`: concepto capturado, no construido.
- `IN_DEVELOPMENT`: implementación en curso.
- `QA_BLOCKED`: construido parcialmente, pero pruebas de aceptación bloqueadas.
- `E2E_VERIFIED`: criterios comprobados con evidencia; aún NO publica.
- `READY_FOR_EXTRACTION`: elegible para PR de salida independiente.
- `PROMOTED`: liberado mediante PR separado verificado.

**Importante:** esta rama es una instantánea de código desde Nara QA. Si se mantiene el PR #385 simultáneamente, su evolución y la de Fábrica deberán coordinarse para evitar dos fuentes de verdad.
