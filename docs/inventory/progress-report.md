# Inventory 360° — informe de avance para verificación

Fecha de corte: 2026-11-25 (actualizado con Bloques 7 a 10). Rama: `nara/inventory-360-design` (PR #778), espejo en `claude/inventory-360-completion-das5ri`.
Estado: **no certificado**. Sin merge, sin despliegue, sin SQL en producción, sin cambios en Stripe.

## Estado de la rama
- 114 commits por delante de `main`, 134 archivos (5 923 inserciones). `main` reconciliado sin conflictos (merge `b8584d0`).
- Dependencias: `npm ci` funciona; el bloqueo de DNS/npm que tuvo Nara quedó resuelto.

## Bloques completados en esta etapa
| Bloque | Commit | Qué incluye |
|---|---|---|
| 1. Auditoría y compilación | `5a5cd02` | `npm ci`, typecheck y `next build` en PASS; esquema QA verificado (28 tablas con RLS, RPC instaladas). |
| 2. Integración con Garciloga | `5a5cd02` | Rutas `/inventario` y `/inventario/mis-activos`; menú lateral (empresa, equipo, personal) visible solo con `inventory_assets` / `inventory_operations`; sesión del navegador, nunca service role; cada RPC vuelve a validar membresía, licencia, asiento y ubicación. |
| 5. Lotes y unidades | `bc5a5b8` | Productos con lotes en «Registrar movimiento», sugerencia FEFO, bloqueo de lote caducado y de sobregiro, alta de lote en línea, conversión decimal exacta. |
| 3. Interfaces operativas | `71db25d` | «Ficha del activo» (accesorios, historial inmutable, costo solo con permiso); «Seguimiento»: mantenimiento, préstamos vencidos, garantías, bajas (el solicitante no aprueba), reservas. |
| 4. Compras | `7b93e73` | Órdenes con 1–50 partidas, borrador editable, revisión, autorización por otra persona, recepción parcial por partida con lote, historial, condiciones de proveedor (mínimo, empaque, entrega). Sin envío a proveedores ni pagos. |
| 7. QR y escaneo | `7c6d322` | Codificador QR propio (sin servicios externos), etiquetas individuales e impresión masiva, QR en la ficha, escaneo con cámara (BarcodeDetector) o lector/teclado, búsqueda por serie y código de barras; la etiqueta no da permisos y se rechaza la de otra organización. |
| 8. Pocket, Onboarding y Offboarding | `4fb9b8b`, `fa24100` | «Mis activos» en «Mi trabajo» (Pocket) y en el menú Clásico; «Reportar incidencia» solo sobre equipo propio, sin poder cambiar la custodia; panel «Personas» (Incorporación/Salida) con checklist de equipo, accesorios y responsivas; recuadro «Equipo pendiente de devolución» en el checklist de salida existente; «Incidencias» en Seguimiento. No bloquea salidas ni genera descuentos. |
| 9. Nara Inventory Intelligence | `745fbd3`, `fce6010` | «Abastecimiento inteligente»: demanda real 30/90 días, tendencia, cobertura vs. tiempo de entrega, punto de reorden con stock de seguridad, inventario en tránsito y órdenes pendientes, redondeo a mínimo y empaque, transferencia antes de compra (solo ubicaciones visibles), exceso, baja rotación, garantías por vencer, transferencias pendientes, diferencias de conteo e inconsistencias del ledger; rankings agrupados por unidad; «Ver cálculo» explica la fórmula. Solo lectura. |
| 10. Ajustes y permisos | `e729d2f` y último commit | «Administración» dentro de Ajustes: «Permisos vigentes» por ubicación (consultar antes de modificar, edición por casilla), «Responsables y ubicación» (responsable/suplente distintos, contacto, desactivar solo sin existencias/equipos/sububicaciones/transferencias), «Políticas de reposición», «Alertas y parámetros» (días de aviso de caducidad usados por Nara Intelligence) e «Historial de cambios» inmutable por trigger con antes/después. Sin escalamiento: no se otorgan permisos a owner/admin ni sin asiento. |
| 6. Responsivas | `ca9f67e`, `5e69242` | PDF propio (entrega, préstamo, devolución, daños, baja) guardado en el archivero privado; solicitud de firma con el módulo existente de Documentos y Firmas; nunca se declara firmado sin confirmación; «Mis responsivas» para el empleado. |

## Candidatos SQL nuevos (instalados solo en QA `lfbviwinvgcydgcpfezp`)
24. `qa-lot-rpc.sql` — checks 11/11 PASS
25. `qa-purchase-multiline-rpc.sql` — checks 15/15 PASS
26. `qa-asset-document-rpc.sql` — checks 12/12 PASS
27. `qa-employee-assets-rpc.sql` — checks 12/12 PASS
28. `qa-replenishment-rpc.sql` — checks 10/10 PASS
29. `qa-settings-rpc.sql` — checks 11/11 PASS

Orden completo en `docs/inventory/integration-release-gate.md`. Siguen siendo candidatos: falta convertirlos en migraciones versionadas y reproducirlos en una base QA limpia.

## Pruebas (resultados reales)
| Prueba | Resultado |
|---|---|
| `npx tsc --noEmit` | PASS |
| `next build` | PASS |
| `node --test tests/inventory-*.test.mjs` | PASS |
| `npm test` completo | 64 fallas, **todas preexistentes en `main`**; 0 nuevas (comparado contra línea base de `origin/main`) |
| Pruebas de guías de Nara | Sin regresiones; las 3 fallas que quedan ya existen en `main` (turnos rotativos y Time Off) |
| SQL QA autorización (`qa-authorization-dashboard-checks.sql`) | PASS 11/11 |
| SQL QA bajas (`qa-retirement-rpc-checks.sql`) | PASS 12/12 |
| QR: decodificación con OpenCV (1–213 caracteres, versiones 1–10, 8 máscaras) y QR renderizado en Chromium | PASS (60/60 aleatorios; etiqueta real decodificada exacta) |
| Escaneo con cámara en dispositivo real | **NOT RUN** (iOS Safari no tiene BarcodeDetector: usa el campo manual) |
| Navegador con usuarios autenticados por perfil | **NOT RUN** |
| Generación de responsiva con subida real a Storage y firma real | **NOT RUN** |
| Concurrencia E2E y pruebas móviles | **NOT RUN** |

## Guías de Nara (AGENTS.md)
`inventario-360`, `inventario-seguimiento-de-activos`, `compras-de-inventario` (administración) y `mis-activos` (empleado). Ruta `inventario` registrada en `docs/nara/usage-guide-routes.json`; preguntas en `docs/nara/usage-guide-questions.json`.

## Pendiente
- Onboarding de equipo (`/teams/.../onboarding`) está apagado en producción (GARCILOGA_TOOL_LABS); la incorporación se atiende desde «Personas» en Inventory 360°.
- Parámetros de aviso de garantía y anticipación de mantenimiento: columnas creadas pero aún no conectadas a los cálculos (no se muestran en la UI).
- Migraciones versionadas de los 29 candidatos y reproducción en QA limpio.
- Pruebas en navegador con propietario, administrador, responsable de almacén, operador, empleado, usuario sin licencia y usuario de otra organización.
- Limitación conocida: «Compras» lista solo órdenes abiertas.

Avance estimado: ~90 % de funcionalidad; certificación pendiente de migraciones y pruebas E2E.
