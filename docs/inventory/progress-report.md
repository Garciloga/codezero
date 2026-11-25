# Inventory 360° — estado de cierre y certificación

**Corte 2026-11-25. Certificación pendiente.** PR [#778](https://github.com/Garciloga/codezero/pull/778), rama `nara/inventory-360-design`. Punto de partida `d1b8fd51db7b34670cddfc9e1fd74f4f7a158e6e` (122 commits, 167 archivos). Línea base de `main` `480e78aa582d26eb829458fc0c7308e84423ac3b`. Los cambios se prepararon sin merge, despliegue, SQL de producción, cambios en Stripe Live ni contratación de servicios.

**Cobertura funcional local 78,3 % (18 de 23 circuitos con evidencia de pruebas). Certificación autenticada 0 % (0 de 23 circuitos completos en QA con usuarios reales).** Los porcentajes miden las filas de la matriz, no el volumen de código ni el porcentaje histórico estimado. Los checks SQL de QA con identidades simuladas se contabilizan por separado.

## Estado de los 14 bloques

| Bloque | Estado de este corte | Evidencia o condición pendiente |
|---|---|---|
| 1. Auditoría y compilación | Verificación parcial | Instalación limpia y suites dirigidas ejecutadas. Ver tabla de pruebas. |
| 2. Integración con Garciloga | Implementada | Inventario, Mis activos, Clásico, Pocket y catálogo modular en código. El acceso de Inventory comprueba membresía, licencia y asiento, con la excepción de propietario interno. E2E pendiente. |
| 3. Interfaces operativas | Implementadas en alcance base | Altas, ficha, historial paginado de existencias y custodia, vínculo y custodia de equipo con accesorios. |
| 4. Compras | Validación SQL | Partidas múltiples, recepciones parciales e historial paginado de recibidas y canceladas. |
| 5. Lotes y unidades | Validación SQL | Registro de lote, conversiones, FEFO y búsqueda por código. Selectores en movimientos, reservas, compras, transferencias y auditorías. |
| 6. Responsivas | Validación parcial | Generación local y contratos de datos verificados. Subida y firma reales pendientes. |
| 7. QR, etiquetas y escaneo | Validación parcial | Alternativa manual en Chromium. Cámara e impresión física pendientes. |
| 8. Pocket, Onboarding y Offboarding | Implementado en código | Checklist de incorporación bajo la bandera existente y checklist de salida integrado. Recorridos autenticados en dispositivos pendientes. |
| 9. Nara Inventory Intelligence | Validación SQL | Recomendaciones determinísticas, alertas configurables de garantía y aviso de mantenimiento en Seguimiento. |
| 10. Ajustes y permisos | Validación SQL | Configuración, vigencia de permisos, ámbitos y alertas. |
| 11. UX/UI | Validación parcial | Emerald claro/oscuro, foco, formularios, navegación y tablas con CSS propio. Pruebas dirigidas en escritorio, tablet y móvil emulados. La revisión autenticada de todas las pantallas, Android nativo y hardware está pendiente. |
| 12. Guías y conocimiento | Guías de Inventory validadas | Guías públicas genéricas, preguntas y manifiesto. Cobertura dirigida de Inventory correcta. Fallas generales de Nara en la tabla de pruebas. |
| 13. Seguridad y migraciones | Validación parcial | 29 candidatos versionados, 8 migraciones incrementales, replay de PostgreSQL local y comparación estructural con QA. Falta réplica Supabase QA del esquema completo y certificar los cambios nuevos con Auth y Storage reales. |
| 14. Certificación funcional | Pendiente | El resultado de cada circuito figura abajo. Falta certificar usuarios reales, responsivas, cámara física y todos los recorridos completos. |

Cambios de código en `b6ad4b11`, `ff992322`, `a90ba92a`, `6a4b0879` y `cc7f5f45`. Informe inicial en `cb7a925b`. Las entradas `inventory_assets` e `inventory_operations` del catálogo persistente se prepararon desactivadas y el catálogo de aplicación las declara sin precio ni checkout.

## Pruebas ejecutadas

| Prueba | Resultado | Alcance |
|---|---|---|
| `npm ci` | PASS | Rama y `main`, con caché local en directorio temporal. |
| `npm run typecheck`, `npm run lint` | PASS | Lint ejecuta typecheck en este repositorio. El reintento pasó con 4608 MB de heap después de que el límite predeterminado se agotara. |
| `node --test tests/inventory-*.test.mjs` | PASS 23/23 | Suites de Inventory. |
| Integración dirigida | PASS 4/4 | Catálogo comercial, documentos de empleado, firmas y offboarding. |
| Regresión dirigida de navegación | PASS 4/4 | Navegación de espacios, experiencia de empresa, Pocket y excepción de propietario interno. |
| `node --test tests/nara-usage-guides.test.mjs tests/nara-usage-guides-questions.test.mjs tests/nara-guide-coverage.test.mjs` | FAIL global | Cobertura de rutas pasó. Se reprodujeron duplicados previos en el corpus y respuestas faltantes de turnos rotativos y Time Off. |
| Preguntas de Inventory con el motor local de Nara | PASS 24/24 del corpus y 57/57 FAQ | Cada respuesta devolvió `grounded_excerpt` y la fuente esperada. |
| `npm run test:nara` | PASS 19/19 | Suites generales de Nara que incluye ese script. |
| `npm test` en `main` | FAIL, línea base verificada | 6721 pruebas, 6653 PASS, 64 FAIL, 4 SKIP. |
| Contraste de las 64 fallas de `main` | 64/64 reproducidas en rama | Se repitieron los 47 archivos afectados con 325 pruebas. Coinciden el archivo y el nombre de las 64 aserciones fallidas. |
| `npm test` en rama | FAIL global | 1063 suites reportadas por archivo, 1003 PASS y 60 FAIL en la primera corrida completa. Incluyó 13 archivos adicionales frente a la línea base con un nivel de detalle distinto del runner. |
| Repetición de los 60 archivos fallidos en la rama final | 414 pruebas, 350 PASS, 64 FAIL | Con el entorno de la línea base se corrigieron la clasificación de las 32 tablas y tres aserciones de rescate FAQ afectadas por el vocabulario. Las 64 aserciones restantes coinciden por archivo y nombre con `main`. Las demás diferencias de la primera corrida no reaparecieron. |
| `npm run build` | FAIL en prebuild | Se detuvo en `qa-prisma-cs-am-showcase.test.mjs`. Las mismas tres aserciones se reprodujeron al ejecutar esa suite en `main`. |
| `next build` | PASS | Tras generar las secciones de localización, compiló Next.js 16.4.6 con TypeScript y 400 páginas estáticas. Se usaron valores de entorno de compilación y 4608 MB de heap. El build del candidato final terminó con código 0. |
| Replay limpio PostgreSQL 17.12 | PASS 37/37 migraciones y 30/30 scripts | Base local desechable, con dependencias mínimas de Auth, catálogo, archivero y metadatos de Storage. |
| Checks SQL de QA | PASS 3/3 | Autorización, contexto de trabajo y vínculo de documentos. Fixtures e identidades simuladas dentro de transacciones revertidas. |
| Concurrencia PostgreSQL 17.12 | PASS 3/3 | Dos consumos simultáneos dejaron saldo 3, una sola asignación conjunta se confirmó y una solicitud idéntica concurrente produjo un solo movimiento. |
| Chromium a 1440, 768 y 360 px | PASS 3/3 | Datos simulados. Activos, tabla de movimientos, foco por teclado, desbordamiento y búsqueda manual. |
| Rutas locales sin sesión | PASS 3/3 | `/inventario` y `/inventario/mis-activos` redirigieron a `/login`. La ruta de evidencia devolvió 404 para una solicitud sin parámetros autorizables. |
| E2E autenticadas en QA | NOT RUN | Sin sesiones de los siete perfiles ni entorno QA desechable completo con Auth, aplicación y Storage listos. |
| Escaneo en Android físico y recorrido Pocket/Clásico autenticados | NOT RUN | Sin dispositivo físico ni sesiones reales de QA. |

## Circuitos

La columna local cubre pruebas de la lógica o el SQL del circuito. La certificación exige atravesar el flujo completo con el usuario y servicio reales.

| Circuito | Local | Certificación QA | Evidencia local |
|---|---|---|---|
| Creación de una ubicación | PASS | NOT RUN | Setup SQL |
| Registro de un activo | PASS | NOT RUN | RPC de catálogo y custodia |
| Registro y vínculo de cargador | PASS | NOT RUN | Catálogo y vínculo SQL |
| Asignación conjunta de equipo | PASS | NOT RUN | Transacción, validación, reintento y carrera local |
| Generación de responsiva | PASS | NOT RUN | Formato y generación de PDF en las pruebas unitarias |
| Subida real del PDF a Storage privado | NOT RUN | NOT RUN | Depende de Storage y aplicación autenticada |
| Firma real de responsiva | NOT RUN | NOT RUN | Depende de sesión de firmante y del archivero real |
| Consulta desde Pocket | NOT RUN | NOT RUN | Disponible en código, pendiente recorrido autenticado |
| Préstamo y devolución | PASS | NOT RUN | Estado, fecha y devolución en SQL |
| Mantenimiento | PASS | NOT RUN | Agenda y transición de estado SQL |
| Garantía | PASS | NOT RUN | Fechas y umbrales de vencimiento SQL |
| Baja autorizada | PASS | NOT RUN | Cambio con aprobación independiente |
| Registro de mercancía | PASS | NOT RUN | Alta de catálogo SQL |
| Creación de lotes | PASS | NOT RUN | Alta, existencia y caducidad en SQL |
| Entradas y salidas | PASS | NOT RUN | Libro mayor, saldo y concurrencia SQL |
| Reservas | PASS | NOT RUN | Reserva, surtido y liberación SQL |
| Transferencias parciales | PASS | NOT RUN | Despacho, recepción parcial y saldo |
| Orden con múltiples productos | PASS | NOT RUN | Checks de partidas y aprobación |
| Recepciones parciales | PASS | NOT RUN | Diferencias y recepciones acumuladas |
| Auditorías y conciliaciones | PASS | NOT RUN | Conteo, control de versión y segregación |
| Recomendaciones de abastecimiento | PASS | NOT RUN | Fórmula, permisos y alertas SQL |
| Onboarding y Offboarding | NOT RUN | NOT RUN | Checklists leídos en SQL. Recorrido de aplicación pendiente |
| Escaneo QR en dispositivo compatible | NOT RUN | NOT RUN | Alternativa manual verificada en Chromium. Cámara física pendiente |

Perfiles reales en QA, todos **NOT RUN**. Propietario, administrador, responsable de almacén, operador, empleado, usuario sin licencia y usuario de otra organización. Los checks con rol Postgres y reclamaciones simuladas dan evidencia de autorización SQL, pero no acreditan un inicio de sesión real.

## Seguridad y esquema

Se consultó QA `lfbviwinvgcydgcpfezp`. Coincidieron las columnas y sus valores predeterminados, 58 índices, 247 restricciones y RLS de las 32 tablas de Inventory frente al replay local. Los primeros 23 candidatos coinciden byte a byte con el historial de migraciones de QA. Los otros seis tienen 36 definiciones de función coincidentes en el catálogo de QA y carecen de entrada en ese historial. Las ocho migraciones incrementales de este cierre se probaron en PostgreSQL local.

| Hallazgo del asesor de seguridad de QA | Resultado y alcance |
|---|---|
| RLS sin política directa, 332 avisos INFO en todo QA | Los 32 de Inventory se verificaron individualmente. RLS habilitado, 0 políticas directas y sin privilegios de lectura o escritura de tabla para `anon` o `authenticated`. Se comprobó también la falta de privilegios directos de columna para ambos roles. Los demás avisos pertenecen a otros módulos. [Regla 0008](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) |
| `search_path` mutable, 1 WARN | Afecta `public.perf_required_level`. Las 84 entradas comprobadas de funciones de Inventory tenían `search_path` fijado cuando eran `SECURITY DEFINER`. [Regla 0011](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable) |
| `SECURITY DEFINER` ejecutable por anónimos, 4 WARN | `perf_external_invitation_preview`, `perf_external_submit`, `screening_candidate_consent` y `screening_consent_preview`. Las funciones de Inventory comprobadas carecen de ejecución para `anon`. [Regla 0028](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) |
| `SECURITY DEFINER` ejecutable por usuarios autenticados, 59 WARN | El resultado no incluyó RPC públicas de Inventory. Sus wrappers públicos comprobados eran `SECURITY INVOKER`; la autorización de negocio se evalúa en las funciones privadas. [Regla 0029](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) |
| Protección de contraseñas filtradas desactivada, 1 WARN | Ajuste global de Auth de QA. Se documenta para revisión de la administración de la plataforma. [Protección de contraseñas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) |

Los checks locales cubren aislamiento por organización, membresía, licencia, asiento, permisos por ubicación, costos, aprobación independiente, inmutabilidad, validación de entradas, idempotencia, caducidad de lotes y carreras contra el mismo saldo y activo. Se conservaron los controles de historial y la excepción de propietario en su organización interna. La carga de fotografías valida tamaño, firma de archivo y extensión, registra SHA-256 y publica una URL de descarga de 60 segundos tras comprobar acceso. Las facturas requieren permiso de costos. Falta comprobar bytes y políticas con el servicio Storage realmente configurado, además de revocación de permisos a través de la aplicación, firma real y roles E2E.

## Límites antes de la revisión independiente

- Hace falta una copia limpia de Supabase QA con el esquema base completo. PostgreSQL local reproduce el lote de Inventory desde dependencias mínimas y no incluye los servicios reales de Auth ni Storage.
- La especificación original menciona importación CSV con simulación, exportación auditada, auditoría patrimonial avanzada, borradores sin conexión y kits/recetas. Esos frentes requieren alcance y evidencia propios. La comparación actual cubre los circuitos de esta entrega y no los acredita.
- La aprobación de compras y conciliaciones conserva la comprobación existente de propietario o administrador en los triggers. El rol de operación por sí solo no lo habilita.
- La devolución atómica conserva la condición registrada de cada accesorio. Puede registrarse un accesorio por separado cuando su condición o devolución difiere. Adjuntar evidencia, generar el PDF y firmar son pasos con confirmaciones distintas.
- Las capturas de escritorio, tablet y móvil corresponden a la prueba local con datos simulados. El modo oscuro se verificó en el viewport móvil.

El [orden exacto de migraciones y la reversión](integration-release-gate.md#orden-para-una-futura-instalación-autorizada) quedan preparados para revisión. **Producción y Stripe Live permanecieron intactos.**
