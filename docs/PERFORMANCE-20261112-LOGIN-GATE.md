# Rendimiento: exclusión de solicitudes simultáneas en Login

Continúa PERFORMANCE-20261112-PR677-REVIEW.md. Main comprobado: `689c74a`; base del bloque: `fa07d7f`. Cambios preparados para el PR #686.

## Archivos y corrección

`app/(public)/login/page.tsx`: una referencia local al componente excluye sincrónicamente nuevos envíos de acceso, registro y recuperación mientras una solicitud está pendiente. Antes, deshabilitar mediante estado React dejaba una ventana anterior al siguiente renderizado. La misma referencia cubre submit y recuperación; se reclama después de validar y se libera en finally ante éxito, respuesta de error o excepción.

Se mantienen las validaciones, el consentimiento, los destinos internos permitidos, la persistencia de sesión, el contenido del formulario y su indicador busy. No se cambian las APIs de autenticación, permisos, RLS, SQL, dependencias o estilos. La referencia no guarda credenciales ni comparte estado entre instancias. Es una exclusión local: no garantiza idempotencia entre pestañas, dispositivos o después de desmontar el formulario.

`tests/login-first-action.test.mjs`: cuatro casos con los manejadores reales, hooks y HTTP simulados. Reproduce activaciones antes de un commit de React, verifica exclusión entre acciones, reintento tras fallo HTTP/red, confirmación de registro sin sesión, consentimiento obligatorio, validación de correo y rechazo de un destino externo.

## Comparación reproducible

Con el mismo test y una copia aislada de `fa07d7f`, sin modificar la rama:

| Secuencia antes del siguiente renderizado | Antes | Después |
| --- | ---: | ---: |
| Acceso, acceso, recuperación | 3 solicitudes | 1 solicitud |
| Registro, registro | 2 solicitudes | 1 solicitud |
| Recuperación, recuperación, acceso | 3 solicitudes | 1 solicitud |

Versión anterior: 1 caso PASS y 3 FAIL, con las solicitudes adicionales observadas por los mocks. Versión corregida: 4 PASS, 0 FAIL. Son conteos de operaciones sintéticas, no latencia, INP, LCP, CLS ni consumo de memoria. No se enviaron solicitudes de autenticación reales ni se crearon cuentas.

```sh
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec tests/login-first-action.test.mjs
```

Para la comparación anterior, crear un directorio temporal con `git archive fa07d7f`, enlazar las dependencias instaladas y copiar solamente este test desde la rama corregida. Ejecutar allí el mismo comando; los tres fallos de concurrencia son el resultado esperado de la comparación, no una validación exitosa del código anterior.

## Validaciones y límites

- Pruebas focalizadas: Login, registration-details, harkat-communications-qa-login y home-dashboard, **36 casos PASS y cero fallos**. Se ejecutaron directamente con Node con `--test-isolation=none --test-reporter=spec`, sin el comando agregado que incluye otras validaciones. Las cuatro pruebas nuevas también pasan en ejecución aislada de su archivo.
- Semgrep estricto, seis reglas sobre app/lib: 2.301 archivos, cero hallazgos y cero errores. No se cambió su configuración.
- Escaneo focalizado de los dos archivos: un hallazgo preexistente en el texto de validación «Las contraseñas no coinciden», con la misma ruta, detector y hash en ambas versiones; cero hallazgos introducidos. El resultado absoluto sigue teniendo ese hallazgo: no se añadieron excepciones, comentarios de supresión ni entradas permitidas. Esto no resuelve el escaneo global pendiente.
- Compilación Next.js 16.4.3, TypeScript y generación de 315 páginas estáticas completadas: salida **0**. Se usó `npm exec --ignore-scripts -- next build` con dos workers, límite de heap de 6 GiB y las variables placeholder existentes, sin prebuild agregado ni credenciales adicionales. Compilación 20,3 s, TypeScript 93 s y generación 8,4 s; son tiempos de esta ejecución, sin comparación de velocidad del build.
- No se ejecutaron E2E, Playwright ni navegadores. No se midió interacción real de Android, fallos del proveedor de autenticación ni métricas web de campo.

## Integración y avance

El PR #677 conserva una extracción distinta del formulario a login-form.tsx. Este bloque no incorpora esa extracción ni cambia #677: al integrarlo deberá conservarse la referencia y los controles de ambos manejadores en la ubicación final, y adaptarse la ruta del test. La compilación local de #686 no valida esa futura combinación.

Rama `perf/navigation-search-index`, PR #686 borrador. Sin merge ni despliegue; siguen pendientes los controles de integración ya documentados. No se atribuyen cambios de producción a este bloque. Reversión: revertir el commit funcional, sin restaurar SQL o datos.

Inventario anterior: 25/37 tareas locales. Se añade y cierra la tarea concreta 38, exclusión de envíos simultáneos en Login, identificada en la revisión de #677. Avance local: **26/38 = 68,42%**. El denominador aumenta por una corrección concreta descubierta, no por las validaciones ni el diagnóstico. No se incluyen E2E y no es un porcentaje de despliegue o certificación productiva.
