# Orbit X · Inspector contextual de Prisma

Fecha: 28 de octubre de 2026, America/Mexico_City.
Rama: `feat/orbit-x-integral-20261028`.
Base: `98cffbb4a3f868e273a7fa322465fd434b7ee2a5`.
Código: `3a377caeb6e9f4a1e3e5a1920b7e9225b8ac2079`.
Main comprobado al inicio: `59387850a9ace2fa2a8c97e5a95df7294fa77a31`.

## Fase 6 · Implementación

Se sustituye el inspector inline del árbol por un componente contextual reutilizado por lienzo y etapas. Presenta el contexto conocido, la decisión registrada, justificación y confianza declarada; muestra los estados simulados antes/después que ya entregaba Journey. La diferencia se calcula exclusivamente entre esos estados, sin interpretar éxito, dominio profesional o resultados laborales. Puede incluir efectos diferidos ya observados; no se atribuye toda la variación a una sola elección.

La tabla mantiene números positivos, negativos, cero y ausencias. Si una resta desborda el rango numérico, conserva ambos estados y deja la variación como no disponible. No normaliza métricas a 100 ni muestra moneda. La comparación visual opcional reutiliza `comparisonMetricBars`: cada indicador tiene una escala propia centrada en cero, sin comparar magnitudes entre indicadores.

Los efectos observados permiten volver a su causa registrada. Se corrige el caso en que la causa coincide con la selección actual: el control devuelve el foco al nodo aun cuando el índice no cambia. El anuncio accesible se limita al contexto seleccionado; el panel completo no se anuncia como un bloque atómico al cambiar la selección.

El riesgo se presenta solo si existe el indicador `risk` en los estados autorizados, como saldo narrativo ficticio, sin umbrales, probabilidades ni diagnóstico personal. Las alternativas muestran únicamente etiquetas actuales autorizadas; las opciones históricas, próximos nodos y resultados ocultos no se reconstruyen.

La etapa se recibe solo del ExperienceView público, cuando está presente, y se etiqueta como etapa actual del intento; no se atribuye retrospectivamente a otras decisiones. El lector personal actual puede no proporcionarla: se muestra esa ausencia. No se inventa una relación entre competencias validadas y métricas simuladas. La sección de competencias indica la ausencia de asociación por decisión y enlaza a la vista canónica existente.

## Contratos y permisos reutilizados

- Journey ya autorizado y clonado por `publicExperienceView`, después de `gateExperienceViews`.
- `clampTreeIndex`, navegación de secuencias registradas y límites de la proyección.
- `publicMetricNames` en la composición de servidor: recibe solo claves de estados ya observados, nunca un registro de escenarios futuros. Nombres de métricas fuera de ese conjunto no cruzan al cliente.
- Comparador visual existente; ningún motor de simulación o cálculo de competencias nuevo.
- Textos ES/EN/PT/FR. Los escenarios, sus traducciones narrativas completas y las rúbricas no se importan al componente cliente.

No se modifican lectores, comandos, persistencia, contratos HTTP, RLS, fuentes canónicas ni aislamiento empresarial. La composición corporativa no monta el árbol personal.

## Archivos

- `decision-inspector-model.ts`: proyección de datos observados y allowlist de nombres.
- `decision-inspector.tsx`, `decision-inspector.module.css`, `inspector-copy.ts`: panel, tabla, comparación visual y textos.
- `decision-tree.tsx` y su CSS Module: integración y retirada del inspector anterior, sin una capa de estilos que lo anule.
- `experience-surface.tsx`: etapa y nombres públicos derivados después de los guards existentes.
- `tests/orbit-decision-inspector.test.mjs`: 15 pruebas nuevas.
- `docs/orbit-x/qa/inspector-qa.cjs`: comprobaciones aisladas reproducibles; fuentes externas y límites en su README.
- `inspector-tests.log`, `inspector-qa.json`, `inspector-source-checks.json`, `inspector-validation.json`: evidencias.

## Validaciones

| Comprobación | Resultado | Límite |
|---|---|---|
| Node dirigido | PASS 178/178, sin skips | Incluye 15 pruebas nuevas de proyección y etiquetas |
| Nueva QA del inspector | PASS 11/11 | 7 SSR + 4 ReactDOM con DTO sintéticos |
| Regresión ReactDOM anterior | PASS 14/14 | DOM, foco, media, resize y scroll simulados |
| Sintaxis/imports | PASS 5 archivos tipados | No es TypeScript semántico |
| CSS Modules | PASS 47 referencias / 3 TSX | Selectores existentes, no contraste/layout |
| Sintaxis del harness y whitespace | PASS | Comprobación local |
| Next build / TypeScript integral | BLOCKED | Dependencias de proyecto no disponibles |
| Sesión y RLS reales | NO EJECUTADO | El inspector no hace consultas; fuentes del harness sustituidas |
| Capturas / navegador nativo / APK | BLOCKED | Herramientas de navegador y Android ausentes |

Se probaron valores negativos/cero, ausencias, overflow, getters que no deben ejecutarse, límites, descarte de metadatos ajenos, causas registradas, alternativas ocultas, selección por etapas, restauración de foco y limpieza al retirar el recorrido. Los archivos de soporte existentes se materializaron sin modificarlos; los datos de QA no entran en rutas de producto.

## Pendientes y seguimiento

**76,3% del inventario de código (29/38); seis parciales y tres pendientes.** El denominador v1 se conserva. OX-37 sigue parcial: completar una asociación canónica por decisión exige una fuente autorizada que el contrato actual no entrega. Los campos implementados y los restantes se registran por separado en `implementation-progress.json`.

No se confunde esa falta de fuente con ausencia de competencias de la persona. Tampoco se marca como terminada una relación inexistente mediante una tarjeta vacía. La verificación histórica permanece en 19/50; no equivale a certificación de producción. Sin merge, deploy, cambios remotos, Stripe, flags o sustitución de APK.
