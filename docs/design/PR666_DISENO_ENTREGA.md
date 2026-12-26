# PR 666 · Entrega visual para revisión

23 octubre 2026 · PR real: [#221](https://github.com/Garciloga/codezero/pull/221) · base: `81c175ec3fba150b025cada8fff9737f159780e0`.

Diseño aplicado sobre `ccr-767e5725-190zdo`. **No desplegado, no fusionado, no certificado para producción.**

## Dirección visual

Continúa Garciloga Executive: superficies crema y verde bosque, acento del usuario, tipografía y tokens del producto. La jerarquía separa contexto, tarea principal, evidencia y acciones. Los textos que distinguen lectura, competencia, certificación y evaluación se conservan.

La capa `app/pr666-design.css` se importa al final de las hojas globales del layout y limita sus reglas a las pantallas identificadas. No incorpora dependencias, peticiones, componentes cliente ni animaciones nuevas.

## Cobertura de la guía

| Área | Diseño aplicado |
| --- | --- |
| 1. Cursos | Catálogo con tarjetas, asignación visible, progreso nativo, cabecera, índice plegable con `details`, lectura de ancho acotado y navegación. |
| 2. Asignaciones | Formulario en dos columnas/una en móvil, lista de personas con scroll y selección visible, señales de estado que conservan el texto de cada fila. |
| 3. Talleres | Tarjetas de sesión, etiquetas, recursos, inscripción, entrega y avisos. Conserva la navegación y los recordatorios existentes. |
| 4. Playbooks | Mismo patrón de lectura que cursos, distinción borrador/publicado, acciones, formulario por módulos y progreso del equipo. |
| 5. Liga | Caso semanal destacado, estado desactivado, tabla con primer equipo destacado; sin introducir rankings personales. |
| 6. Experience Center | Controles de 44 px, foco, CSV accesible con teclado, texto legible, cuatro demos adaptadas a móvil y tema del sistema. Solo se modifica CSS; su JavaScript sigue intacto. |
| 7. UX-M03 | Selector con espacio para las etiquetas reales, incluido “(beta)”. En teléfono tiene una fila propia; se conserva el label accesible. |
| 8. Diferenciadores | Refina tarjetas, métricas y brechas sobre el CSS existente. La afirmación de la guía de que no tenía CSS estaba desactualizada en la base consultada. |
| 9. Bloques 2–5 | Hooks de presentación para planes/detalle, radar, readiness, impacto, sucesión, credenciales, feedback, academia/edit y API; recursos, movilidad, oportunidades, editor académico y finops. Jerarquía, formularios, estados y tablas con scroll local. |
| 10. Hooks menores | Empresas/pasos, recorrido comercial, catálogo/diagnóstico/detalle, metadatos editoriales, diplomas/controles, inicio vacío, módulos técnicos, pasaporte, práctica, uso y borradores académicos. |

Se conservan los permisos, banderas, rutas, métodos, nombres y destinos de formularios, atributos `data-*`/`aria-*`, textos legales, APIs, consultas y migraciones. Android/iOS del PR #220 y las integraciones Stripe #213/#214 siguen fuera del alcance. El ajuste de cabecera es web, incluido WebView, como exige UX-M03.

## Revisar el diseño

- [Maqueta navegable](review/pr666-preview.html): 10 áreas con **datos sintéticos** y cambio de tema. Su función es revisar presentación; no se publica como ruta del producto.
- [Cursos móvil](review/courses-390-light.png) · [lector escritorio oscuro](review/reader-1440-dark.png) · [demo móvil](review/experience-390-light.png).
- [Resultados visuales](review/visual-results.json).

Para abrir con estilos y ejecutar la revisión reproducible:

```sh
python -m http.server 8765
# En otra terminal:
node scripts/pr666-visual-review.mjs
node scripts/pr666-contract-check.mjs
```

## Evidencia y límites

- Suite existente: `npm test` PASS, 1056/1056.
- TypeScript: `npm run typecheck` PASS.
- Compilación: `npm run build` PASS.
- Contratos: 19 archivos TSX conservan los atributos de formulario/data/aria; Experience Center conserva todo el HTML y JS fuera de su bloque CSS.
- Revisión Chromium: 81 comprobaciones sobre maquetas y demo estática. Anchos 320/360/390/412/1440 px, temas claro/oscuro, etiqueta completa del selector ES/EN/PT/FR, sin scroll horizontal de documento, apertura/cierre de índice, cuatro pestañas e interacciones locales de la demo.
- Se inspeccionaron capturas de catálogo móvil y lector escritorio oscuro; se corrigió el contraste de las etiquetas oscuras y el espacio requerido por “(beta)”.

**Esto no acredita** las páginas traducidas completas, recorridos autenticados, permisos reales, formularios contra QA, revisión comercial de la demo, navegadores distintos de Chromium ni dispositivos físicos. El entorno no tiene credenciales ni cuentas de QA. Las migraciones y sus verificaciones quedan pendientes. Conservar el PR como borrador y sus compuertas; no marcar el criterio de cierre completo.

La primera ejecución restringida falló en la prueba RV-4 que abre un servidor local y en un subproceso de build. Con red habilitada, la prueba RV-4 pasó 7/7 y la compilación pasó. No se cambió código para ocultar esas restricciones del entorno.


## Continuación autorizada · 23 octubre 2026

[Migraciones y QA posterior](PR666_QA_20261023.md): 15 archivos fuente aplicados exclusivamente a garciloga-qa en tres paquetes, 28 tablas con RLS y 23 controles SQL/RPC reales aprobados con rollback. Se corrigió la carga de catálogos y se completaron 68 textos del editor académico en EN/PT/FR. El propietario indicó continuar la validación de navegador sobre la marcha mediante tickets; no se declara E2E autenticado ni despliegue productivo. Este apartado actualiza los pendientes de migraciones del corte inicial, sin borrar su evidencia histórica.
