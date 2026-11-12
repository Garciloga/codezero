# Revisión local de compatibilidad de #677

Continuación posterior: [extracción Clock/offline compatible](PERFORMANCE-20261112-CLOCK-OFFLINE-COMPAT.md) en el candidato #686. No cambia el estado de integración del PR #677 completo.

Continúa PERFORMANCE-20261111-HOME-INDEX.md. Base examinada: main `689c74a`; PR #677 `3b95b334ed9af8894e76e8bfe024271ba9f048a8`; rama de rendimiento `86fcf6c`. Esta entrega es una revisión documentada, sin cambios de producto ni migraciones.

## Archivos y resultados

- `lib/time-tracking/actor-binding.ts`, rutas de punches/shift-status: la identidad enviada permite rechazar una página obsoleta después de autenticar; no selecciona otro empleado ni concede permisos. Las pruebas con mocks verifican rechazo antes de lecturas de empleado para identidades distintas y versiones inválidas, y conservan la precedencia de autenticación.
- `lib/time-tracking/offline-queue.ts`, `app/asistencia/checada.tsx`: #677 ya implementa cola por organización y usuario, conservación de registros antiguos sin autor, acuses limitados al lote enviado y bloqueo síncrono de captura. No duplicar estas implementaciones. Web Locks serializa modificaciones entre pestañas donde está disponible; su fallback no ofrece esa misma exclusión entre pestañas.
- `app/(public)/login/page.tsx`, `login-form.tsx`, `public/theme-init.js`, bienvenida y widget de Inicio: #677 ya resuelve parámetros antes del formulario y prepara visibilidad de bienvenida por usuario. Las pruebas seleccionadas cubren preferencias aisladas, almacenamiento bloqueado y renderizado del componente real en servidor.

## Compatibilidad pendiente

`git merge-tree --write-tree origin/main refs/review/pr677` detecta conflicto en `app/asistencia/checada.tsx`. En ambas variantes de captura, main aporta mensajes de Presence Shield y #677 añade condiciones de deshabilitado para sincronización, marca no guardada e identidad bloqueada. La resolución debe conservar ambos comportamientos. El auto-merge de otras secciones o de punches no demuestra compatibilidad semántica; falta validación conjunta después de resolver el conflicto.

El formulario de Login usa `busy` y deshabilita controles, pero no tiene una exclusión síncrona anterior al siguiente renderizado para submit/restablecimiento. Las pruebas ejecutadas en esta revisión no acreditan exclusión de envíos concurrentes en ese intervalo. Corrección posterior en #686 y evidencia local: [LOGIN-GATE](PERFORMANCE-20261112-LOGIN-GATE.md); su traslado al formulario extraído de #677 sigue pendiente de integración.

No se trasladaron fragmentos de captura ni se cambió la rama de #677. No se aplicó SQL ni se modificaron controles, apariencia o reglas empresariales.

## Validación permitida

Copia aislada mediante `git archive`, reutilizando dependencias instaladas; comando:

```sh
node --experimental-strip-types --test --test-concurrency=2 \
  tests/action-attempt.test.mjs tests/time-tracking-actor-binding-runtime.test.mjs \
  tests/time-tracking-offline-queue.test.mjs tests/time-tracking-navigation.test.mjs \
  tests/welcome-first-paint.test.mjs tests/inicio-time-clock-widget.test.mjs \
  tests/home-dashboard.test.mjs
```

Resultado: **7 archivos PASS, 0 fallos**, salida de Node 0. Son pruebas unitarias, de código y de integración con mocks; no prueban escritura real, compatibilidad integrada con Presence Shield ni interacción Android. No se ejecutaron E2E, Playwright, scripts de navegador, Next build ni comprobación de tipos en esta revisión documental. La compilación anterior de #686 no valida #677.

No se midieron nuevas mejoras de tiempo, memoria, INP, LCP o CLS. No corresponde atribuir a producción resultados de una revisión local.

## Estado y avance

Documento preparado en la rama `perf/navigation-search-index`, asociada al PR #686 borrador. Sin merge ni despliegue de estas optimizaciones. La integración mantiene pendientes los controles globales previamente documentados; no se repitieron ni se declararon resueltos.

Las tareas concretas originales 6 (revisión de captura/offline de #677) y 7 (revisión de Inicio/Login de #677) quedan revisadas, con pendientes explícitos arriba; esto no equivale a integrar o terminar esos flujos. Inventario: **25/37 = 67,57%** de tareas locales, frente a 23/37 antes de la revisión. No se añaden unidades por el diagnóstico ni se incluyen E2E. Integración, correcciones identificadas y auditorías generales continúan pendientes.

Reversión de este bloque: retirar este documento; no tiene efectos de ejecución.
