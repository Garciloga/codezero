# Sala de espera — Garciloga 360°
Actualización: 24 octubre 2026

Esta es una lista de **dependencias, validaciones y tareas sin código certificado**, no una rama de publicación. No fusionar este PR de planificación a producción.

## Código trasladado: ya NO está en Sala de espera

- **#236 · Recorrido de seis módulos:** integrado/reconciliado en **Zona de despegue #254**. Conserva las rutas absolutas CSS/JS de producción, con navegación de seis pasos y pruebas.
- **#237 · Menú accesible y contraste:** integrado/reconciliado en **#254**; CSS y contratos, con smoke Chromium preparado.
- **#245 · Academia 360°:** módulos, código y siete migraciones versionadas reconciliados en **#254**, sin aplicar SQL a producción ni activar flags.
- **#252 · Legibilidad Inicio Android/PC:** ya incorporado a `main` mediante #251 antes del nuevo paquete; #254 conserva el código sin duplicarlo.

PR fuente y archivos siguen en GitHub para trazabilidad; las cuatro implementaciones **no deben duplicarse** en otro lote. Fuente de control: [Zona de despegue #254](https://github.com/Garciloga/codezero/pull/254) y `docs/operations/ZONA_DE_DESPEGUE_20261024.md`.

## Validaciones y dependencias que siguen en Sala

1. **Academia 360°**: finalizar sincronización QA de migraciones y validar 10 módulos con sesiones reales, organizaciones distintas, roles, RLS, partners, cupos y flags.
2. **Language Pro**: definir proveedor de voz y permiso de micrófono; no habilitarlo sin autorización.
3. **Interfaz**: ejecutar pruebas Chromium/Android físico, contraste WCAG AA, navegación por teclado, tamaño 320/360/390/412 y 1280/1440/1920, menú/recorrido y movimiento reducido.
4. **Producción Academia 360°**: diseñar plan de backup, migraciones transaccionales, rollback, smoke posterior, banderas apagadas por defecto y aprobación expresa del propietario.
5. **Android**: APK firmado y verificación de versión, SHA-256, estabilidad WebView en dispositivo real.
6. **iOS**: compilación/XCTest en Mac, firma y distribución, aún no publicada.
7. **19 cursos existentes**: importación y activación controlada; código de #231 ya publicado, no duplicar.
8. **QA de empresa**: E2E autenticado, invitaciones, bajas, equipos, aislamiento y aprobación de proyectos.
9. **Finanzas**: validar Stripe Test, CFDI/PAC y correo; no modificar Stripe Live sin autorización.
10. **Operaciones**: flags, preview QA y controles de seguridad identificados en checkpoints.

## Verificación disponible del traslado

El código integrado de #254 compiló en Vercel preview `dpl_D2p3zycZNmL2tVzw2oH7MFkdCFdf`, superó 38/38 pruebas dirigidas, Next/TypeScript, y respondió 7/7 rutas HTTP de smoke. **No implica E2E autenticado completo ni autorización para producción.**

## Regla de siguiente despliegue

Solo el paquete de Zona de despegue #254 puede promoverse tras aprobar sus dependencias. No rescatar ramas antiguas ni fusionar directamente PR fuente. La Sala se usa para los pendientes de QA, no para mantener duplicado el código que ya entró a la Zona.
