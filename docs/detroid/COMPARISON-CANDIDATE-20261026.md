# Detroid · comparación de intentos guardados · candidato del bloque 20

Base: 303d2952bed830ac377823eca03838ff1739c68a, PR #262. Estado: código puro y ocho escenarios de prueba preparados; **NOT RUN**. No conectado a API, servicio, UI ni escritura de evidencias. **27% base conservado; ampliado N/D.**

## Comportamiento propuesto

saved-comparison.ts compara dos registros distintos, terminados y de la misma identidad/versión de escenario, mediante replay del motor existente. Devuelve referencias de ID/revisión, diferencias de métricas simuladas, decisiones alineadas por nodo y recuentos separados de ayuda utilizada. Cada lado conserva su propia secuencia: una bifurcación puede situar la misma decisión en posiciones diferentes. Una decisión no visitada en un lado se representa como null y no se califica como error o cambio de elección.

La comparación conserva justificación, confianza declarada y ayuda como hechos distintos. Los nombres izquierda/derecha no afirman orden cronológico: los registros no aportan fechas en este contrato. No declara mejoras sostenidas ni causalidad, no elige un ganador, no puntúa competencias y marca que repetir el mismo caso no aporta evidencia independiente. Rechaza versiones/escenarios distintos, intento incompleto, referencias inválidas, comparación consigo mismo y diferencias numéricas no finitas. No devuelve ramas no visitadas, efectos pendientes, rúbrica o IDs de peticiones.

## Límite de autorización e integración pendiente

El módulo puro **no autentica ni autoriza**. Antes de llamarlo, el futuro servicio debe comprobar sesión activa, propiedad personal de ambos intentos, acceso vivo a ambos y política confiable de comparación; cargar el escenario desde el registro de servidor y comprobar las revisiones esperadas. Debe rechazar contexto corporativo o acceso ajeno, incluso si existe permiso de lectura como líder. El JSON del cliente nunca aportará comandos, métricas, rúbrica ni política.

Pendientes API privada/no-store con parámetros exactos; distinción de conflictos, casos/versiones incompatibles e intentos sin terminar; presentación de ambos recorridos autorizados en ES/EN/PT/FR; selección desde la lista privada; retirada de ambas vistas al perder acceso; pruebas HTTP→servicio→PostgreSQL y navegador. La equivalencia entre versiones/dificultades no está calibrada; este candidato solo admite el mismo escenario/versionado. No sustituye el historial académico, el lector canónico o el plan de desarrollo.

## Validación pendiente por entorno no utilizable

Durante este bloque el ejecutor se desconectó con “executor key changed during session recovery” y después respondió “No usable execution environment is available”. El contexto del entorno lo marca unavailable. El conector de configuración aún informa running/connected; esa observación no demuestra que se puedan ejecutar comandos. Se comprobó que GitHub sí permite leer el corte y preparar cambios. No se modificó infraestructura ni se solicitaron permisos nuevos.

Ocho pruebas preparadas cubren alineación por nodo frente a secuencia, diferencias simuladas, ayuda/confianza/justificación separadas, repetición sin independencia y ausencia de escenas no visitadas, incompatibilidad/incompletitud/revisiones inválidas, aislamiento de entradas/salidas, idempotencia, todos los pares de rutas completas y desbordamiento de diferencias. Son escenarios propuestos, **no resultados aprobados**. Ningún comando de prueba, TypeScript o build se ejecutó sobre este candidato. Los 148 tests y el build de 225 páginas corresponden al bloque 19 ya validado, no al nuevo corte. No se declara el CI aprobado sin observarlo.

Al recuperar un entorno, ejecutar primero:

```bash
node --test --test-isolation=none tests/detroid-saved-comparison.test.mjs
npm run typecheck
node --test --test-isolation=none tests/detroid-*.test.mjs tests/competency-matrix.test.mjs tests/training-plans.test.mjs tests/enfoque-experience.test.mjs tests/f6-mobile-shell.test.mjs
npm run build
```

Revisar resultados antes de integrar la comparación en el servicio/API/UI o aumentar el avance estimado. Sin SQL nuevo, instalación remota, despliegue, flags, producción, Stripe ni APK. Ningún D/epic completo.
