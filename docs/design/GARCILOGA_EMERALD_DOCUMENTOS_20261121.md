# Garciloga · Emerald Premium para Documentos y Firmas (21 nov 2026)

## Alcance del cambio
- Rutas actuales: `/documentos`, `/documentos/equipo`, `/documentos/persona/[userId]`, `/documentos/firmas` y comprobantes.
- Se mantiene el contrato de las APIs existentes: creación de carpetas, carga de documentos, firma, acuse, cancelación, comprobantes, bitácora y descargas.
- Solo se modifican estilos locales del módulo, navegación al módulo de firmas para empleados y un resumen derivado de solicitudes **ya autorizadas**.
- No hay cambios de SQL, roles, políticas de acceso, pagos, ni despliegues.

## Diseño aprobado
- Emerald Premium: encabezado verde profundo, texto blanco, acento menta y tarjetas discretas.
- Superficies y texto respetan el modo claro/oscuro establecido por el usuario; el encabezado permanece verde con contraste explícito.
- Botones con alto mínimo de 46–48 px, estados distinguibles, inputs grandes y foco visible.
- En móvil: layout de una columna, títulos legibles, carpeta en grid adaptable, barra de subida por encima de la navegación inferior.
- Se restablece la selección por casillas en teléfonos para que la acción en lote siga funcionando.

## Validaciones
- Test estático nuevo: `node --test tests/employee-documents-emerald-premium.test.mjs`.
- Regresión de acceso: `npm run test:employee-documents`.
- Guías Nara: `node --test tests/nara-usage-guides.test.mjs tests/nara-usage-guides-questions.test.mjs tests/nara-guide-coverage.test.mjs`.
- Compilación: `npm run typecheck && npm run build` (solo local/QA; no activar deployment).
- Revisión visual manual en anchos **320, 360, 390, 412, 768 y 1440 px** con modo claro y oscuro.
- Probar con roles empleado, líder y administrador; verificar que quien no tiene acceso recibe 404, que los estados coinciden con los datos reales y que no se exponen archivos de otra persona o empresa.
- Probar documentos con nombres extensos, carpetas anidadas, formularios, comprobantes, botón Subir, barra inferior en Android y controles de foco con teclado.
- Ninguna prueba E2E ni certificación se declara aprobada sin evidencia de ejecución.

## Estado de entrega
Rama de desarrollo aislada; **sin merge ni despliegue**. La revisión del PR y las pruebas locales de compilación son puertas previas a publicar.


## Revisión estática adicional (21 noviembre 2026)
- Revisadas las rutas y componentes con el conector GitHub, **24/24 comprobaciones estáticas** correctas antes del último ajuste de rejilla; se comprobó también la nueva corrección de columnas con lectura de código.
- Hallazgo: `/documentos/firmas` enviaba a `/documentos` con «Ir a firmar», pero la página principal solo obtenía `listSignatures` sin montar `SignaturesPanel`. Corregido: ahora se monta el panel de firma solo con solicitudes de la persona autorizada (`scope="SELF"`), sin nuevas consultas o permisos.
- Hallazgo: las filas de documentos sin casilla reservaban una columna de escritorio vacía. Corregido con plantilla de rejilla específica.
- Contrastes calculados: botón primario blanco/esmeralda **5.05:1**, encabezado blanco/verde profundo **9.31:1**, descripción/verde profundo **8.19:1**, estado completado **6.06:1**, estado de advertencia **6.85:1**.
- Confirmado: el repositorio no reporta ejecuciones de GitHub Actions para esta rama y Vercel no devuelve despliegues de la rama en la consulta realizada.
- **NO EJECUTADOS:** `npm run typecheck`, `npm run build`, pruebas automatizadas de documentos/Nara, pruebas visuales de navegador y E2E: el repositorio privado no está disponible como copia ejecutable en el entorno de trabajo, y no se lanzó ningún runner ni despliegue de Vercel. Estos pasos siguen siendo bloqueos para declarar certificación.
- No se creó PR para evitar disparar despliegues de preview asociados a Git. No se modificó `main`, Supabase ni configuración de producción.

## Siguiente validación obligatoria
Una vez disponible un entorno de CI/QA que ejecute la rama exacta:
```bash
npm ci
npm run typecheck
node --test tests/employee-documents-emerald-premium.test.mjs
npm run test:employee-documents
node --test tests/nara-usage-guides.test.mjs tests/nara-usage-guides-questions.test.mjs tests/nara-guide-coverage.test.mjs
npm run build
```
Inspeccionar luego visualmente ancho 320, 360, 390, 412, 768 y 1440 con roles SELF/MANAGER/ADMIN en ambos temas, comprobar firma y acuse reales en QA y dejar constancia de los resultados. **No desplegar sin nueva instrucción expresa del propietario.**
