# Inventory 360° — estado de cierre y certificación

**Corte 2026-11-25. Certificación pendiente.** PR [#778](https://github.com/Garciloga/codezero/pull/778), rama `nara/inventory-360-design`. Punto de partida `d1b8fd51db7b34670cddfc9e1fd74f4f7a158e6e` (122 commits, 167 archivos). Línea base de `main` `480e78aa582d26eb829458fc0c7308e84423ac3b`. Los cambios se prepararon sin merge, despliegue, SQL de producción, cambios en Stripe Live ni contratación de servicios.

**Cobertura funcional local 95,7 % (22 de 23 circuitos con evidencia de pruebas). Certificación autenticada 0 % (0 de 23 circuitos completos en QA con usuarios reales).** Los porcentajes miden las filas de la matriz, no el volumen de código ni el porcentaje histórico estimado. Los checks SQL de QA con identidades simuladas se contabilizan por separado.

## Estado de los 14 bloques

| Bloque | Estado de este corte | Evidencia o condición pendiente |
|---|---|---|
| 1. Auditoría y compilación | Verificación parcial | Instalación limpia y suites dirigidas ejecutadas. Ver tabla de pruebas. |
| 2. Integración con Garciloga | Implementada | Inventario, Mis activos, Clásico, Pocket y catálogo modular en código. El acceso de Inventory comprueba membresía, licencia y asiento, con la excepción de propietario interno. E2E pendiente. |
| 3. Interfaces operativas | Implementadas en alcance base | Altas, ficha, historial paginado de existencias y custodia, vínculo y custodia de equipo con accesorios. |
| 4. Compras | Verificación autenticada local | Compras con varias partidas, autorización separada, recepciones parciales con lote e historial paginado. Incluye una vista de Recepciones para operadores sin permiso de costos. |
| 5. Lotes y unidades | Verificación autenticada local | Registro de lotes, movimientos, reservas y recepción de compra con selector de lote. Las suites SQL cubren conversiones, FEFO y los demás selectores. |
| 6. Responsivas | Validación Auth/Storage local | PDF guardado en bucket privado, descargado mediante URL firmada y firmado por la sesión de empleado. Pendiente QA compartida. |
| 7. QR, etiquetas y escaneo | Validación parcial | Alternativa manual en Chromium. Cámara e impresión física pendientes. |
| 8. Pocket, Onboarding y Offboarding | Verificación autenticada local | Pocket abrió «Mis activos». Los checklists reflejaron la asignación y devolución conjunta. Onboarding mantuvo su bandera y Offboarding su control de acceso. QA compartida pendiente. |
| 9. Nara Inventory Intelligence | Verificación autenticada local y SQL | Recomendaciones determinísticas consultadas con una sesión de operador. Las suites SQL cubren alertas configurables de garantía y aviso de mantenimiento en Seguimiento. |
| 10. Ajustes y permisos | Validación SQL | Configuración, vigencia de permisos, ámbitos y alertas. |
| 11. UX/UI | Validación parcial | Emerald claro/oscuro, foco, formularios, navegación y tablas con CSS propio. Pruebas dirigidas en escritorio, tablet y móvil emulados. La revisión autenticada de todas las pantallas, Android nativo y hardware está pendiente. |
| 12. Guías y conocimiento | Guías de Inventory validadas | Guías públicas genéricas, preguntas y manifiesto. Cobertura dirigida de Inventory correcta. Fallas generales de Nara en la tabla de pruebas. |
| 13. Seguridad y migraciones | Validación parcial | 29 candidatos versionados y 18 incrementales. Replay local limpio de 47 archivos con los esquemas base de Auth y Storage y comparación parcial de esquema con QA. Falta conciliación del historial y réplica QA del esquema completo. |
| 14. Certificación funcional | Pendiente | El resultado de cada circuito figura abajo. Faltan sesiones reales de QA, cámara física y recorridos completos en QA. |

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
| Creación de una ubicación | PASS | NOT RUN | Configuración por RPC con sesión administrativa local |
| Registro de un activo | PASS | NOT RUN | RPC de catálogo y custodia |
| Registro y vínculo de cargador | PASS | NOT RUN | Catálogo y vínculo SQL |
| Asignación conjunta de equipo | PASS | NOT RUN | Transacción, validación, reintento y carrera local |
| Generación de responsiva | PASS | NOT RUN | Formato y generación de PDF en las pruebas unitarias |
| Subida real del PDF a Storage privado | PASS | NOT RUN | Storage API local guardó bytes verificados por tamaño y SHA-256. Descarga firmada para el empleado. |
| Firma real de responsiva | PASS | NOT RUN | Sesión GoTrue de empleado y archivero local confirmaron la firma. Reintento con los mismos IDs y estado COMPLETED. |
| Consulta desde Pocket | PASS | NOT RUN | Sesión GoTrue de empleado en Chromium a 390 px con Pocket activo. «Módulos» abrió «Mis activos» y mostró el equipo asignado. El enlace se ocultó sin asiento. |
| Préstamo y devolución | PASS | NOT RUN | Préstamo y devolución con sesión de administrador. Se rechazó una fecha de vencimiento pasada. |
| Mantenimiento | PASS | NOT RUN | Sesión autenticada verificó agenda, rechazo al iniciar con equipo prestado y cierre anticipado con hora real. |
| Garantía | PASS | NOT RUN | Sesión autenticada guardó una garantía y consultó su aviso de vencimiento. Los umbrales configurables se verificaron en SQL. |
| Baja autorizada | PASS | NOT RUN | El propietario aprobó desde otra sesión. Se rechazó la autoaprobación y se verificaron el estado de baja y el retiro del aviso de garantía. |
| Registro de mercancía | PASS | NOT RUN | Alta de catálogo con sesión administrativa local |
| Creación de lotes | PASS | NOT RUN | Alta y bloqueo de salida por caducidad con sesión local |
| Entradas y salidas | PASS | NOT RUN | Movimientos con sesión local, saldo persistido y concurrencia SQL |
| Reservas | PASS | NOT RUN | Reserva, surtido y liberación por RPC con sesión local |
| Transferencias parciales | PASS | NOT RUN | Despacho y recepción parcial autenticados. Dos reintentos simultáneos registraron una sola recepción. |
| Orden con múltiples productos | PASS | NOT RUN | El administrador creó y envió dos partidas en Chromium. El propietario autorizó en otra sesión. |
| Recepciones parciales | PASS | NOT RUN | El operador registró una recepción parcial con lote en Chromium móvil. El historial mostró las tres recepciones al administrador. |
| Auditorías y conciliaciones | PASS | NOT RUN | Conteo ciego y conciliación por otra sesión autenticada. El operador no pudo autoaprobar. |
| Recomendaciones de abastecimiento | PASS | NOT RUN | Una sesión de operador recibió la recomendación y el origen no autorizado quedó oculto. Suites SQL para fórmula y alertas. |
| Onboarding y Offboarding | PASS | NOT RUN | Chromium con Auth local, hitos de incorporación y alta de salida por HTTP. La devolución conjunta quitó ambos pendientes sin cerrar la salida. |
| Escaneo QR en dispositivo compatible | NOT RUN | NOT RUN | La etiqueta impresa se decodificó con ZBar y una cámara virtual abrió la ficha en Chromium. Falta leerla con la cámara de un dispositivo físico. |

Perfiles reales en QA, todos **NOT RUN**. Propietario, administrador, responsable de almacén, operador, empleado, usuario sin licencia y usuario de otra organización. Los checks con rol Postgres y reclamaciones simuladas dan evidencia de autorización SQL, pero no acreditan un inicio de sesión real.

## Seguridad y esquema

Se consultó QA `lfbviwinvgcydgcpfezp`. Coincidieron las columnas y sus valores predeterminados, 58 índices, 247 restricciones y RLS de las 32 tablas de Inventory frente al replay local. Los primeros 23 candidatos coinciden byte a byte con el historial de migraciones de QA. Los otros seis tienen 36 definiciones de función coincidentes en el catálogo de QA y carecen de entrada en ese historial. Las 18 migraciones incrementales se probaron en PostgreSQL local.

| Hallazgo del asesor de seguridad de QA | Resultado y alcance |
|---|---|
| RLS sin política directa, 333 avisos INFO en todo QA | Los 33 de Inventory se verificaron individualmente. RLS habilitado, 0 políticas directas y sin privilegios de lectura o escritura de tabla para `anon` o `authenticated`. Se comprobó también la falta de privilegios directos de columna para ambos roles. Los demás avisos pertenecen a otros módulos. [Regla 0008](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) |
| `search_path` mutable, 1 WARN | Afecta `public.perf_required_level`. Las 84 entradas comprobadas de funciones de Inventory tenían `search_path` fijado cuando eran `SECURITY DEFINER`. [Regla 0011](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable) |
| `SECURITY DEFINER` ejecutable por anónimos, 4 WARN | `perf_external_invitation_preview`, `perf_external_submit`, `screening_candidate_consent` y `screening_consent_preview`. Las funciones de Inventory comprobadas carecen de ejecución para `anon`. [Regla 0028](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) |
| `SECURITY DEFINER` ejecutable por usuarios autenticados, 59 WARN | El resultado no incluyó RPC públicas de Inventory. Sus wrappers públicos comprobados eran `SECURITY INVOKER`; la autorización de negocio se evalúa en las funciones privadas. [Regla 0029](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) |
| Protección de contraseñas filtradas desactivada, 1 WARN | Ajuste global de Auth de QA. Se documenta para revisión de la administración de la plataforma. [Protección de contraseñas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) |

Los checks locales cubren aislamiento por organización, membresía, licencia, asiento, permisos por ubicación, costos, aprobación independiente, inmutabilidad, validación de entradas, idempotencia, caducidad de lotes y carreras contra el mismo saldo y activo. Se conservaron los controles de historial y la excepción de propietario en su organización interna. La carga de fotografías valida tamaño, firma de archivo y extensión, registra SHA-256 y publica una URL de descarga de 60 segundos tras comprobar acceso. Las facturas requieren permiso de costos. El PDF de responsiva pasó verificación de bytes y firma en Storage local. La fotografía y las restricciones de costos y revocación también se verificaron en ese entorno. La validación en QA compartida sigue pendiente.

## Límites antes de la revisión independiente

- Hace falta una copia limpia y autorizada de Supabase QA con el esquema base completo. El laboratorio ejecutó GoTrue, PostgREST y Storage sobre PostgreSQL con dependencias mínimas.
- La especificación original menciona importación CSV con simulación, exportación auditada, auditoría patrimonial avanzada, borradores sin conexión y kits/recetas. Esos frentes requieren alcance y evidencia propios. La comparación actual cubre los circuitos de esta entrega y no los acredita.
- La aprobación de compras y conciliaciones conserva la comprobación existente de propietario o administrador en los triggers. El rol de operación por sí solo no lo habilita.
- La devolución atómica conserva la condición registrada de cada accesorio. Puede registrarse un accesorio por separado cuando su condición o devolución difiere. Adjuntar evidencia, generar el PDF y firmar son pasos con confirmaciones distintas.
- Las capturas de escritorio, tablet y móvil corresponden a la prueba local con datos simulados. El modo oscuro se verificó en el viewport móvil.

El [orden exacto de migraciones y la reversión](integration-release-gate.md#orden-para-una-futura-instalación-autorizada) quedan preparados para revisión. **Producción y Stripe Live permanecieron intactos.**


## Verificación posterior al SHA `11f00a66` — 2026-11-25

- Se integró la revisión explícita de accesorios. La asignación, el reintento y la devolución conjunta quedaron verificados por RPC con sesiones reales de Auth local.
- Se verificaron siete sesiones locales de GoTrue con los perfiles propietario, administrador, responsable de almacén, operador, empleado, sin licencia y de otra organización. Los cuatro perfiles habilitados consultaron el snapshot de prueba. Empleado, usuario sin licencia y otra organización recibieron denegación para esa consulta administrativa.
- El replay desechable ejecutó las 44 migraciones de Inventory con PostgreSQL 17.12, GoTrue v2.187.0, PostgREST v14.5 y Storage API v1.11.11. QA compartida conserva sus 36 suites SQL documentadas y su historial existente. La nueva migración queda en la rama.
- La responsiva pasó por HTTP en Next.js 16.4.6. El empleado descargó el PDF con URL firmada y completó su firma. Se comprobó SHA-256 y el rechazo de una sesión de otra organización. El aviso de firma conserva la clave de deduplicación del archivero. Su entrega no se probó en el esquema reducido. En QA compartida se confirmó el permiso de firma exclusivo del servidor mediante una consulta de catálogo.
- Typecheck/lint, 23 archivos de pruebas de Inventory y cuatro archivos de integración pasaron. La prueba ampliada de Nara ejecutó 17 aserciones, con 14 PASS y las tres fallas generales ya reproducidas. La validación dirigida de Nara pasó 25/25 preguntas del corpus y 57/57 FAQ.

- La política HTTP permite solicitar cámara solamente desde `/inventario`. Si la navegación interna heredó una política que la bloquea, «Usar cámara» vuelve a abrir el escáner conservando el ámbito y la ubicación autorizados. El permiso del dispositivo y la entrada manual se mantienen. La lectura con cámara física sigue pendiente.
- En el replay local pasaron 36 suites SQL vigentes, incluida la nueva verificación del vínculo legado y de firma. La suite comercial y de Storage pasó tras agregar una organización interna sintética que reproduce el prerrequisito existente en QA compartida. Las suites históricas del vínculo directo corresponden al esquema anterior al paso 44.
- En el candidato actualizado se repitieron los 47 archivos de la línea base de `main` (`480e78aa`). Se ejecutaron 325 pruebas. Las 64 fallas coinciden por archivo y nombre, sin aserciones nuevas en ese conjunto.
- El asesor de seguridad de QA volvió a reportar las cinco categorías detalladas arriba. Inventory aparece únicamente en los 33 avisos INFO por tablas con RLS y acceso directo cerrado.
- El build directo de Next.js 16.4.6 del candidato actualizado pasó compilación, TypeScript y generación de 400 páginas estáticas. El comando con el prebuild del repositorio falló en Prisma en el corte anterior, con las tres mismas aserciones en `main`.
- Los commits de implementación de este corte son `1e447813` (custodia, responsivas y permisos de firma), `79944df8` (política de cámara y reapertura del escáner) y `012c2f57` (acceso de Pocket y guías de Nara).
- «Módulos» de Pocket incorpora «Mis activos» para la organización seleccionada cuando el servidor confirma acceso a Inventory Assets. La ficha de activos mantiene su autorización a nivel de ruta y RPC. La configuración de Pocket se conserva.
- El build del SHA de código `012c2f57` pasó y sirvió la prueba de navegador. Se verificó también «Mi trabajo» en Clásico a 1440 px. En el laboratorio reducido faltaban algunas dependencias de presencia y notificaciones ajenas al circuito, que devolvieron 503.
- El retiro del vínculo legado queda sin aplicar en QA compartida. Se coordina como el paso 44 para mantener el flujo existente hasta que el entorno autorizado sirva la ruta revisada. No hubo merge, despliegue, SQL de producción ni cambios en Stripe Live.
- Chromium comprobó la búsqueda por código en pantalla móvil, el encabezado de cámara limitado a `/inventario` y el bloqueo del botón de custodia hasta confirmar la revisión de accesorios. Dos solicitudes simultáneas con la misma clave devolvieron el mismo resultado y registraron una sola asignación conjunta.


## Validación de checklists, evidencia y QR — 2026-11-25

| Circuito local | Resultado | Prueba ejecutada |
|---|---|---|
| Onboarding con la bandera habilitada | PASS | La sección de administración pasó de «Sin equipo asignado todavía» a mostrar el portátil, su cargador y la responsiva por generar. El formulario de hitos existente guardó su confirmación. Una persona con acceso de equipo pudo ver a la persona, sin el panel administrativo de Inventory. |
| Onboarding con la bandera apagada | PASS | La pantalla y la ruta de hitos devolvieron 404 ante una sesión administrativa válida. |
| Offboarding | PASS | El endpoint inició una salida real de laboratorio. La vista de gestión mostró ambos activos pendientes, la del empleado mostró su checklist compartido y la otra organización recibió 404. Tras la devolución conjunta, la vista indicó que no había equipo pendiente. El cierre se rechazó mientras quedaban tareas obligatorias y se completó después de resolverlas y confirmar el cierre. |
| Fotografía privada | PASS | Dos cargas concurrentes de un PNG devolvieron 201 y 200 con un único registro. La descarga firmada de una sesión autorizada devolvió los mismos bytes y SHA-256. Los bytes diferentes con la misma clave devolvieron 409. |
| Costos y revocación | PASS | El operador con permiso de ubicación pudo descargar la fotografía. La factura requirió permiso de costos en carga y descarga. Al revocar el permiso de ubicación, la misma sesión dejó de poder pedir nuevas descargas y cargar archivos. Las URLs firmadas emitidas antes de la revocación conservan su vigencia de hasta 60 segundos. |
| Impresión y lectura virtual de QR | PASS | Se decodificó la salida imprimible real de Inventory con ZBar y un fotograma aportado por la cámara virtual de Chromium llevó a la ficha con una sesión autorizada. El dispositivo físico y la impresora física siguen como NOT RUN. |

El laboratorio usó GoTrue y PostgREST con las migraciones originales de Onboarding y Offboarding y sus dependencias reducidas. Las pruebas de archivos usaron la API de Supabase Storage local. En QA compartida solo se observó la rama principal del proyecto. Siguen pendientes las sesiones reales de QA y una copia limpia del esquema completo.
- La aplicación cargó la etiqueta de vista previa y la impresión con módulos alineados a píxeles enteros. Chromium móvil abrió la ficha a partir de un fotograma de una cámara virtual y liberó la cámara al terminar.
- Se corrigió la lista de incidencias que fallaba al recibir más de 50 filas. La migración aditiva introduce búsqueda por código o nombre y páginas por cursor para «Seguimiento» y «Mis incidencias», además de páginas para «Historial de cambios». Los controles de administración cargan más ubicaciones y personas por página.
- La suite SQL de paginación pasó con más de 100 filas y fechas iguales. Verificó el final de ambas listas, la búsqueda por código más allá de las primeras 100 incidencias, el aislamiento de los cursores y la autorización del historial.
- Pasaron el build completo de Next.js con 400 páginas estáticas, las 23 suites de Inventory, las 37 suites SQL vigentes y el replay limpio de las 45 migraciones. La validación dirigida de Nara pasó 26/26 preguntas de Inventory y 57/57 FAQ. Su suite general conserva tres fallas conocidas. Las 64 fallas contrastadas con `main` coinciden por archivo y nombre.
- Chromium verificó la tercera página y la búsqueda en Seguimiento y Mis incidencias, además de la tercera página del Historial de cambios. La interfaz cargó y guardó un responsable y una ubicación fuera de las primeras 100 opciones.
- Los commits de implementación de este corte son `9a198cde` para QR y `bfa63e49` para paginación. La migración nueva queda preparada en la rama. La QA compartida, producción y Stripe Live permanecieron intactas.

## Preverificación de QA y CI — 2026-11-25

| Verificación | Resultado | Evidencia |
|---|---|---|
| Catálogo de QA compartida con acceso de solo lectura | PASS | PostgreSQL 17.11, 33/33 tablas de Inventory con RLS, cero permisos directos para `anon` o `authenticated` y 36 entradas de Inventory en el historial. |
| Prerrequisitos de esquema para el candidato `1ffc237d` | Pendientes | Las dos RPC de paginación del paso 45 todavía no existen en QA compartida. El vínculo legado todavía concede ejecución a `authenticated` y su revocación sigue el paso 44. Se conservaron el esquema y el historial. |
| Certificación autenticada y escaneo físico | NOT RUN | Supabase enumera únicamente la rama principal del proyecto QA. El entorno de ejecución carece de sesiones o secretos configurados para los siete perfiles y de una cámara física conectada. |
| GitHub Actions del candidato | NOT RUN | Los seis jobs de build, seguridad, evidencia y navegadores figuran como fallidos en GitHub, con cero pasos ejecutados. GitHub informó un problema de facturación de la cuenta o límite de gasto. El job de build de la línea base en `main` muestra el mismo bloqueo. |
| Revisión independiente de Nara | Pendiente | El PR permanece en borrador. La revisión formal queda después de reunir la evidencia autenticada de QA. |

Ejecuciones consultadas. [Build y navegadores del PR](https://github.com/Garciloga/codezero/actions/runs/45707560412) · [Seguridad del PR](https://github.com/Garciloga/codezero/actions/runs/45707559968) · [Evidencia del PR](https://github.com/Garciloga/codezero/actions/runs/45707560414) · [CI de main](https://github.com/Garciloga/codezero/actions/runs/45405284732)

La matriz conserva 22/23 circuitos con evidencia local y 0/23 certificados en QA compartida. No se lanzaron jobs adicionales ni se cambiaron límites de gasto.

### Aprovisionamiento de perfiles de prueba

Se crearon siete cuentas sintéticas independientes con la API administrativa de GoTrue en el laboratorio aislado. Los siete inicios de sesión y las 14 comprobaciones de acceso a Assets y Operations pasaron. El responsable de almacén recibió acceso de ubicación con aprobación y costos. El operador pudo operar con esos dos permisos desactivados. El empleado, la cuenta sin asiento y la cuenta de otra organización quedaron fuera de la administración de la ubicación. Las credenciales de prueba se conservaron en el entorno local, fuera del repositorio.

El conector del proyecto compartido de QA carece de una operación administrativa de Auth y el entorno carece de una credencial de administración vinculada para ese proyecto. La organización solo tiene conectados QA compartida y producción. Una rama alojada de Supabase puede generar cargos. Se mantuvo el requisito de cero gasto adicional y los 23 circuitos de QA compartida siguen como NOT RUN.

## Recepciones, mantenimiento y pruebas autenticadas — 2026-11-25

El commit `ecb790e6` agrega «Recepciones» para quien puede operar en la ubicación sin permiso para ver costos. El paso 46 limita la cola a órdenes autorizadas y parcialmente recibidas de esa organización, ubicación y ámbito. La pantalla omite costos, moneda, condiciones de pago y acciones de compra. La consulta requiere permiso de operación y el registro mantiene la autorización de cada recepción en el servidor. La guía de Compras y el corpus de Nara incluyen la nueva pantalla.

El commit `0bde2438` corrige el cierre cuando un mantenimiento termina antes de la hora programada. El paso 47 conserva la hora prevista, registra la hora real y mantiene obligatorios la fecha de cierre y el resultado. Los permisos y las transiciones auditadas de custodia se conservan.

| Verificación adicional en el laboratorio | Resultado | Evidencia |
|---|---|---|
| Operaciones de mercancía con sesiones GoTrue | PASS | Ubicaciones, productos, lotes, movimientos, reservas, transferencias parciales con reintentos concurrentes, conteo ciego, conciliación y recomendación de compra sin revelar orígenes ajenos. |
| Circuito de compra en Chromium | PASS | El administrador registró dos partidas y envió la orden. El propietario autorizó en otra sesión de escritorio. El operador registró una recepción parcial de lote a 390 px y completó el resto por RPC autenticada. La orden salió de la cola y el historial administrativo mostró las tres recepciones. |
| Ciclo de vida de activos con sesiones GoTrue | PASS | Préstamo y devolución, mantenimiento anticipado, garantía y baja con autorización de otra sesión. Se verificaron los estados persistidos y las alertas de garantía. |
| Next.js 16.4.6, TypeScript y lint | PASS | Build con 400 páginas estáticas y `npm run lint` completo. El build sirvió la prueba autenticada de Chromium. |
| Consultas de recepción y permisos | PASS | SQL con rollback verificó la exclusión de borradores y órdenes cerradas, la ausencia de costos en la cola y el rechazo a un usuario de solo lectura. |
| Suite de Inventory y suites de integración | PASS | 23 archivos de Inventory y 4 archivos de integración de archivero y Offboarding. |
| Migraciones y regresión SQL | PASS | 47 migraciones aplicadas en orden en una base local vacía con los prerrequisitos de laboratorio y 37 suites vigentes en el laboratorio. Las pruebas de compras y mantenimiento pasaron también en la base del replay. |
| Nara | PASS dirigido · FAIL general | Pasaron 27/27 preguntas de Inventory y 57/57 FAQ. La suite general detallada pasó 14/17 aserciones y reprodujo las tres fallas generales de la línea base. |
| Regresión contra `main` | Sin nuevas fallas | Los 47 archivos dirigidos ejecutaron 325 pruebas. Las 64 fallas coinciden con `480e78aa` por archivo y nombre. |

El orden de implementación y reversión se mantiene en la [guía de liberación](integration-release-gate.md). Una consulta de solo lectura en QA compartida confirmó que la cola del paso 46 todavía no existe y que mantenimiento conserva la restricción original que sustituye el paso 47. Ambos pasos quedan preparados para QA autorizada, junto con el cotejo del esquema completo previo a la revisión de Nara. La cobertura local conserva 22/23 circuitos y la certificación en QA compartida sigue en 0/23. Queda pendiente el escaneo con cámara física. La evidencia del PDF y la firma corresponde al corte anterior con Storage local disponible. Un reintento en este corte devolvió 503 en la subida porque el servicio local de Storage estaba detenido. En este corte la QA compartida, producción y Stripe Live permanecieron intactas. No hubo merge, despliegue ni gasto adicional.

## Ensayo transaccional sobre QA compartida — 2026-11-25 (hora de México)

- Consulta directa del proyecto `garciloga-qa` (`lfbviwinvgcydgcpfezp`): 36 entradas históricas de Inventory, 33/33 tablas con RLS, 0 con acceso directo de anon/authenticated, 106 funciones (40 públicas invoker y 66 privadas), 0 EXECUTE anon, 0 definers públicos y 0 definers sin search_path fijado.
- Se ensayaron los pasos 45, 46 y 47 del candidato `f2293f6d6359db6b5cb7b80cec175a9010e2b9ed` dentro de una única transacción con rollback, sin registrar migraciones. El primer intento reveló que `organization_memberships.display_name` es obligatorio en QA compartida y faltaba en los fixtures de paginación. Se corrigió exclusivamente el fixture en `8a0c6ca537f1543d8c652d931e4fa25b11b6d530`. Al encadenar suites se aisló el rol SQL con RESET ROLE y RESET de la reclamación sub entre ellas.
- Repetición: **PASS** de las tres migraciones y cuatro suites SQL (`qa-incident-settings-pagination-checks.sql`, `qa-purchase-multiline-rpc-checks.sql`, `qa-lifecycle-rpc-checks.sql`, `qa-audit-schema-boundary-checks.sql`). Se verificaron paginación y autorización, recepción sin costos, cierre anticipado de mantenimiento y frontera de seguridad (110 funciones durante el ensayo). No equivale a Auth real.
- Consulta posterior al rollback: 36 entradas históricas intactas; las RPC de paginación y cola de recepciones no instaladas, restricción original de mantenimiento conservada y cero organizaciones de prueba residuales. Las migraciones siguen pendientes de instalación autorizada y conciliación canónica; paso 44 no ensayado ni revocado. Cobertura local 22/23; certificación autenticada compartida 0/23. Sin merge, despliegue, producción, Stripe Live ni gasto adicional. Sigue pendiente el replay del esquema completo, el dispositivo físico y la revisión independiente final.

### Segunda ronda de revisión independiente SQL — 2026-11-25 (hora de México)

Sobre el candidato `9f87ae93a9a59ceb318454057ef4e2296db66719` y exclusivamente en `garciloga-qa` (`lfbviwinvgcydgcpfezp`):

- PASS del ensayo del paso 44 (revocación coordinada del vínculo legado) y cinco suites con savepoints y rollback: `qa-responsiva-server-boundary-checks.sql`, `qa-audit-responsiva-intents-checks.sql` (15), `qa-audit-evidence-guard-checks.sql` (10), `qa-audit-storage-commercial-checks.sql` (12), `qa-audit-group-custody-checks.sql` (11). Se verificó el cierre de acceso directo al vínculo incluso para service_role durante el ensayo, firma exclusiva del servidor, idempotencia, rechazo de eventos obsoletos, evidencia con autorización vigente, aislamiento y custodia revisada. La acreditación de bytes y la política Storage son comprobaciones SQL, no cargas físicas ni firmas desde navegador.
- PASS de seis suites adicionales en transacciones revertidas, 81 aserciones: autorización/dashboard (11), workspace (21), activos de empleado (12), reposición (10), insights (16), ajustes (11). Incluyen licencias y asientos, revocación, límites por ubicación, denegación de autoescalada, aislamiento de empresa, restricciones de costos, alertas y recomendaciones determinísticas de inventario. No se atribuye certificación a las sesiones reales de Auth ni al motor completo de Nara.
- Asesor de seguridad de QA: 33 INFO de Inventory por RLS sin política directa, correspondientes al modelo de tablas cerradas; ningún hallazgo WARN asociado a objetos Inventory. Persisten 65 WARN globales fuera de Inventory (incluida protección de contraseñas filtradas desactivada). No se cambió la configuración global.
- Verificación posterior: 36 entradas de historial intactas, cero organizaciones con nombre de fixture Inventory rollback, bucket privado de 4 MiB conservado, política permisiva de prueba ausente; el vínculo legado conserva su permiso anterior porque el paso 44 se revirtió. Sigue pendiente coordinar su revocación definitiva con la ruta revisada. El paso 44 y los pasos 45–47 ya cuentan con ensayo SQL en QA compartida, no instalación permanente.
- Cobertura funcional local 22/23 y certificación autenticada compartida 0/23 sin cambios. No se reparó el historial canónico ni se ejecutó replay del esquema completo en una réplica aislada. No se hicieron cambios de código de aplicación, merge, despliegue, producción, Stripe Live ni gasto adicional.

### Tercera ronda: revisión de aplicación y Nara Inventory Intelligence — 2026-11-25 (hora de México)

- Revisión estática de las rutas de evidencia y responsivas, contexto de empresa y componentes de inteligencia: las rutas mantienen los controles de sesión/RPC, origen en mutaciones, límites, hash y rutas privadas; la revisión no sustituye pruebas HTTP reales ni constituye certificación de seguridad exhaustiva. La UI de inteligencia se reinicia por organización y ubicación/alcance. Las recomendaciones no realizan compras ni transferencias.
- **Hallazgo reproducido (FAIL funcional, cobertura de abastecimiento):** `inventory_replenishment` selecciona los primeros 200 productos elegibles por nombre e ID, sin indicador de truncamiento. Con 203 productos elegibles sintéticos, la RPC devolvió 200 y omitió el producto Tóner que tenía recomendación de compra. Las cifras, el ranking y el mensaje de ausencia de recomendaciones de `InventoryReplenishment` pueden interpretarse como globales aunque sean parciales. No confundir esta prueba con los 22/23 circuitos históricos; se amplía el alcance de certificación.
- **Corrección candidata de contrato ensayada (PASS SQL, no instalada):** sobre el cuerpo final de `20261125033229_inventory_360_audit_replenishment.sql`, separar el CTE `candidates` en `eligible` (mismos filtros, sin LIMIT) y `candidates AS (SELECT * FROM eligible ORDER BY name,id LIMIT 200)`. Agregar al JSON `'product_count',(select count(*) from eligible)`, `'has_more_products',(select count(*)>200 from eligible)`, y `'warranty_alert_days',case when p_scope='assets' then coalesce((select warranty_alert_days from public.inventory_settings where organization_id=p_org and scope=p_scope),30) else null end`. Se ejecutó exclusivamente dentro de una transacción revertida de QA compartida: las 10 aserciones originales de reposición siguieron pasando; la prueba ampliada comprobó 203 elegibles/200 visibles, has_more_products=true y horizonte de garantía nulo para Operations.
- **Hallazgo de UI (revisión estática):** el título de garantías dice 30 días aunque el backend usa el umbral configurable. Consumir warranty_alert_days en la UI y probar valores distintos de 30. Antes de declarar cerrado el hallazgo de volumen, implementar paginación estable o un resumen global autorizado, exponer cobertura visible/total y no mostrar el ranking parcial como global. El contrato ensayado solo detecta el truncamiento, no recupera los tres productos omitidos.
- No hay checkout con Next.js instalado en este entorno para cumplir AGENTS.md; no se editó aplicación ni se ejecutó build. Tampoco se creó una migración versionada sin la CLI. La propuesta SQL queda documentada para integración y pruebas junto a la UI; no sustituir ni editar migraciones históricas. Repetir QA y verificar contrato, permisos, filtros y guías de Nara antes de certificación.
- Verificación posterior: 36 entradas históricas, 0 organizaciones de fixture y RPC original restaurada. El defecto sigue abierto en el código candidato. No se hizo merge, despliegue, cambio permanente en QA/producción, Stripe Live ni gasto adicional. Certificación autenticada compartida 0/23.

### Cuarta ronda: candidato paginado de abastecimiento — 2026-11-25 (hora de México)

- Se preparó una RPC nueva `inventory_replenishment_page(uuid,uuid,text,uuid,integer)` con wrapper público invoker, función privada definer con search_path vacío, EXECUTE exclusivamente para authenticated, misma verificación de organización, ubicación, licencia y permisos que el cálculo anterior. Conserva la RPC original sin cambios. Paginación por UUID estable, límite 1–100, total elegible, indicador de más páginas, cursor y horizonte configurable de garantía. El cursor debe corresponder a un producto elegible de ese alcance. No garantiza una instantánea transaccional entre solicitudes; cambios de catálogo/stock/permisos requieren reiniciar o volver a validar el recorrido. Las listas auxiliares aún se repiten por página.
- Ensayo en QA compartida dentro de transacción revertida: **16/16 aserciones PASS** (10 bloques de comprobación previos adaptados a la nueva RPC, 6 adicionales). 203/203 productos elegibles recuperados en páginas de 100, 100 y 3, sin duplicados, incluyendo el producto previamente omitido. Se rechazaron cursor de producto exclusivo de otra ubicación, límite 101 y acceso anónimo; se mantuvieron las pruebas de aislamiento y recomendaciones. En Assets, una garantía a 40 días no apareció con el umbral de 30 y sí apareció después de configurar 45. Operations no devuelve horizonte de garantía.
- Candidato reproducible en [qa-replenishment-pagination-candidate.sql](qa-replenishment-pagination-candidate.sql), commit `6e2ff49f4fabada96349dd39a41acaf8f1b1ab00`; pruebas en [qa-replenishment-pagination-candidate-checks.sql](qa-replenishment-pagination-candidate-checks.sql), commit `b19babd7f74e8dabeca66e3a6056a3ce942ba274`. Son archivos de revisión, NO una migración registrada ni un contrato activo.
- Pendiente: generar migración mediante CLI, integrar parser y UI con carga de páginas, comprobar cursor/duplicados y cambios de contexto, representar indicadores y rankings como parciales hasta completar la lectura; consumir warranty_alert_days en el título, actualizar guía, ejecutar build y QA autenticada. El candidato no resuelve por sí solo el defecto visible. Las cifras de cobertura histórica siguen siendo 22/23 local y 0/23 autenticada compartida, con los nuevos defectos de escala fuera de la matriz histórica.
- Sin merge, despliegue, cambios de producción ni contratación de servicios. Las pruebas SQL no acreditan sesiones reales de usuario.

### Quinta ronda: compatibilidad conjunta y cierre del ensayo SQL — QA compartida

- Candidato congelado para el ensayo: `e5eb60af697a0487beca987dbba92795244394f3`. Se ejecutaron conjuntamente los pasos 44–47 y el candidato de paginación de abastecimiento en `garciloga-qa` dentro de una sola transacción con rollback. Los seis conjuntos de pruebas se aislaron con savepoints: frontera de responsivas, paginación de incidencias/ajustes, compras multilínea/recepciones, ciclo de vida/mantenimiento, frontera de esquema y paginación a 1,003 productos. Resultado **6/6 PASS**. La expectativa de la frontera de esquema se ajustó exclusivamente en el ensayo de 110 a 112 funciones por las dos nuevas RPC; la prueba del esquema existente no se alteró.
- El candidato de paginación recuperó 1,003/1,003 productos en 11 páginas, incluyendo nombres repetidos; pasó revocación de asiento, cursor invalidado, ubicación ajena y garantías de 30/45 días. No son pruebas de concurrencia real entre peticiones HTTP, ni certificación de navegador.
- Verificación posterior al rollback: 36 entradas históricas intactas, 106 funciones actuales, cero organizaciones de prueba, RPC nuevas ausentes y vínculo legado sin modificación. La revocación del paso 44 sigue coordinada con el reemplazo de la ruta.
- Los requisitos de AGENTS.md y de migración con CLI siguen sin poder cumplirse en el entorno de edición disponible: Node 22.16.0, no checkout, no Next instalado, no Supabase CLI, sin resolución DNS de registry.npmjs.org/github.com. El contrato de integración y los archivos candidatos permanecen listos; no se generó ni aplicó una migración versionada nueva ni se editó la interfaz. No se contrató un runner ni se modificó producción. Próximo trabajo productivo: ejecutar el handoff en el checkout con dependencias; repetir las mismas pruebas tras integración y probar los siete perfiles reales.

## Cierre ronda 3 — Bloque 1, Bloque 3 (G1–G4), Bloque 5 y Bloque 7 — 2026-11-26

Rama `nara/inventory-360-design`, PR #778 en borrador, sin merge. Checkout `~/workspace/inventory-360/codezero` (ZIP, sin `.git`). Logs de esta ronda en `~/workspace/inventory-360/round3/logs/block7-*.log`; línea base en `~/workspace/inventory-360/round2/baseline-report.md`. Sin merge, despliegue, producción, Stripe Live ni gasto adicional. Sin acceso a Supabase QA durante toda la ronda (bloqueo B2): todo el SQL del Bloque 3 es borrador sin ejecutar en ninguna base.

### Línea base y Bloque 1

- Línea base (rama @ `bf3f95d`): `npm test` **6.893 tests, 6.824 pass, 65 fail, 4 skipped**; Inventory 172/172; `test:nara` 127/127; trío de guías 14/17 con los 3 fallos preexistentes (pregunta duplicada 195 vs 197; 2 preguntas sin evidencia: turnos-rotativos, politicas-time-off).
- Bloque 1 (paginación de abastecimiento) aplicado y subido en 3 commits: `80c6867d` (migración `20261126041235_inventory_360_replenishment_pagination.sql` + `replenishment.mjs` + `.d.mts`), `3592207c` (componente + test de página, 26 tests), `ba8257ba` (guías Nara + 2 preguntas + boundary `<>110` → `<>112`). Post-Bloque 1: Inventory 198/198 (24 archivos); `npm test` **6.919 / 6.850 / 65 fail** con la lista de fallos **idéntica** a la línea base (cero fallos nuevos).

### Bloque 3 — integración G1–G4 (decisión de Isaac 2026-11-25 22:02 CST: "Sí, desarróllalo")

| Grupo | Commit | Archivos | Tests de grupo | Inventory tras el grupo | Contenido |
|---|---|---|---|---|---|
| G1 CSV + exportaciones auditadas | `8e31b7ef` | 16 | 38/38 | 236/236 | Migraciones `20261126070903` (importación CSV) y `20261126071223` (exportación auditada); guía nueva `inventario-importacion-exportacion-csv` (5 FAQs) + 3 preguntas. Correcciones en integración: `li.quantity` → `li.ordered` como cantidad; `toExportRow` en `ExportPanel`. |
| G2 auditoría patrimonial + DLQ | `26ebc323` | 18 | 15/15 | 251/251 | Migraciones `20261126072332` (auditoría patrimonial: tablas `inventory_patrimonial_audits` + `inventory_patrimonial_audit_lines`) y `20261126072503` (fallos de comando / DLQ `inventory_command_failures`); 2 guías nuevas (`auditoria-patrimonial-de-inventario`, 6 FAQs; `operaciones-fallidas-de-inventario`, 4 FAQs) + 3 preguntas. Corrección: pregunta reformulada ("mi empresa" → "la empresa"). El panel de fallos no re-ejecuta comandos (el payload no se guarda, solo su hash); el registro de fallos es por llamada explícita, no automático en los ejecutores. |
| G3 offline + kits/recetas | `bc54fe0f` | 16 | 33/33 | 284/284 | Migraciones `20261126074913` (kits) y `20261126075045` (kinds de libro mayor). La migración de kinds reemplaza `inventory_apply_stock_event` (único escritor de saldos): verificada como copia exacta del cuerpo original + 2 casos. Correcciones: coma doble en `admin.ts`; pregunta de kits reformulada; parche de dominio aplicado; test de dominio reapuntado al `domain.mjs` real. |
| G4 rendimiento + paginación auxiliar | `504f17a4` | 26 | 26/26 en staging + 23/23 regresión | 310/310 | Migraciones `20261126080455` (página de alertas), `20261126080627` (página de lotes), `20261126080759` (página de dossier de empleado), `20261126080932` (página de recepciones). Corrección: la función real es `inventory_employee_equipment` (no `inventory_employee_assets`). `inventory_purchase_read` se redefine (misma firma) con recepciones acotadas a las primeras 50 + `receipt_total` + `receipts_next_cursor`. La FAQ nueva de alertas va como párrafo de sección, no como 8ª FAQ (máx. 7). Simulación local solo-cliente: 10.000 alertas en 98 páginas, 201–566 ms. |

**Límites honestos de G3 (sin RPC):** no hay RPC de creación/lectura de kits («Guardar kit» sin endpoint; los kits listados son siempre vacíos en cliente); no hay RPC de saldos para productos sin lote («Producir» bloqueado en cliente); no hay creación de borradores desde formularios. **Seguimiento documentado de G4:** `inventory_lot_search` sigue con límite 100 sin cursor ni total; las 4 listas auxiliares de abastecimiento (`warranties_expiring`, `transfers_pending`, `count_differences`, `inconsistencies`) se repiten completas en cada página del Bloque 1; cada página de alertas recalcula el CTE completo de `inventory_insights` en el servidor. **EXPLAIN en QA: NOT RUN (B2).**

### Boundary de funciones inventory_* — 148

Recuento estático propio sobre TODAS las migraciones del checkout, simulando CREATE/DROP FUNCTION en orden de archivo (script y salida en `round3/logs/block7-function-count.py` y `block7-function-count.log`): **148 funciones** en total; **112 excluyendo solo el Bloque 3** y **110 excluyendo Bloque 1 + Bloque 3**, reproduciendo exactamente la línea base medida en QA; **cero DROP FUNCTION de inventory_\***. Las 10 migraciones del Bloque 3 añaden **36 funciones nuevas**: G1 4+5=9; G2 9+6=15; G3 0+4=4 (`inventory_apply_stock_event` es REPLACE, no suma); G4 2+2+2+2=8 (`inventory_purchase_read` es REPLACE, no suma). 112+36=148. `docs/inventory/qa-audit-schema-boundary-checks.sql` línea 8 actualizada de `<>112` a `<>148` (commit de cierre de esta ronda). El check sigue sin ejecutarse en QA (B2).

### Bloque 5 — revisión UX

Revisión ~90% con **34 hallazgos** (1 bloqueante B1 impresión de etiquetas, 15 mayores, 18 menores) y 10 NOT RUN. Informe en `~/workspace/inventory-360/round2/block5-report.md` (2026-11-26 03:50 UTC).

### Bloque 7 — verificación final (esta ronda, HEAD `504f17a4` antes del commit de corrección)

| Verificación | Resultado | Números exactos |
|---|---|---|
| `npm ci` | PASS | exit 0, ~17 s; Node v24.22.1, npm 10.9.4 |
| `NODE_OPTIONS=--max-old-space-size=4608 npm run typecheck` | PASS | 0 errores, 14,8 s |
| `NODE_OPTIONS=--max-old-space-size=4608 npm run lint` | PASS | lint = typecheck en este repo (sin ESLint); 10,5 s |
| `node --test tests/inventory-*.test.mjs` | PASS | **310/310**, 38 archivos, ~4,4 s |
| `npm run test:nara` | PASS | **127/127** |
| Trío de guías Nara | FAIL (preexistente) | **14/17**; los mismos 3 fallos de la línea base, misma causa raíz (pregunta duplicada, ahora 207 vs 209 por +12 preguntas: Bloque 1 +2, Bloque 3 +10; mismas 2 preguntas sin evidencia: turnos-rotativos, politicas-time-off) |
| `tests/nara-usage-guides-labels.test.mjs` | PASS tras corrección | 1/1 (ver corrección abajo) |
| `npm test` completo (final) | FAIL (línea base) | **7.031 tests, 6.962 pass, 65 fail, 4 skipped**, 13m17s; lista de fallos **idéntica** a la línea base §7.1 (65/65 mismos nombres; cero nuevos, cero desaparecidos) |
| `next build` directo | PASS | exit 0, 3m57s; «Compiled successfully in 99s»; TypeScript OK; 405 páginas estáticas (ver nota abajo) |
| `npm run prebuild` | PASS | exit 0, 3m03s; 123 resúmenes con fail 0; todos los pasos corrieron, incluidos los de Prisma y `test:nara:native` final (155 pass); el aborto OOM de la línea base NO se reproduce (ver nota abajo) |

**Corrección atribuible al candidato (Bloque 7):** la primera corrida completa de `npm test` dio **66 fail** (7.031 / 6.961 / 66): un fallo nuevo, `tests/nara-usage-guides-labels.test.mjs` — «every quoted label in the guides exists in the real screens». Causa: dos citas «…» en guías nuevas del Bloque 3 no existen literales en el código de la app: G1 «Fila 4: SKU requerido» (el mensaje real es «SKU requerido.» y fila/columna son columnas de tabla, no parte del mensaje) y G4 «Se muestran X de Y alertas» (el componente interpola los números: `Se muestran {model.visibleAlerts} de {model.alertCount} alertas.`). Corrección mínima en `lib/usage-guides/admin.ts` (commit `775bdfef9d7493486fe59156d8eb11caec52a1d2`): G1 «por ejemplo, en la fila 4, «SKU requerido»»; G4 «la sección indica cuántas alertas se muestran del total» (sin citar la frase compuesta; «Ver más alertas» se mantiene, es literal). Verificado tras la corrección: labels 1/1 PASS, trío de guías 14/17 (mismos 3 preexistentes), Inventory 310/310, typecheck PASS, y `npm test` completo repetido: **7.031 / 6.962 / 65 fail**, lista idéntica a la línea base. Ninguna otra corrección.

**Nota sobre el build directo:** el FAIL de la línea base (2 errores Turbopack por el import dinámico `lib/localization/sections/${locale}-${section}.json`) se explica ahora: esos JSON son artefactos generados por `scripts/localization-sections.mjs`, un paso del propio prebuild, y **no existían** en el checkout fresco cuando corrió el build de la línea base (04:05 UTC); la corrida prebuild de la línea base los generó a las 04:07 UTC antes de abortar, y desde entonces el build directo pasa: Bloque 1 ×3 (incluido uno con caché limpia) + este ×1 = 4 PASS consecutivos. No es atribuible al Bloque 1 ni al Bloque 3; es una particularidad preexistente del repo: un `next build` directo sobre un checkout sin las secciones generadas falla.

**Nota sobre el prebuild:** el dato de la línea base (aborto por OOM del `tsc` interno de `scripts/enterprise-modular-offline-check.mjs`, sin NODE_OPTIONS, tras 347/347 tests) **no se reproduce** en esta ronda: el `tsc` interno pasó y el prebuild completo terminó con exit 0. No se editó el prebuild ni el script offline-check. La diferencia es ambiental: la línea base arrancó con ~458 MB libres; en esta corrida había 3.324 MB disponibles (total 7.934 MB). El OOM es una limitación ambiental preexistente dependiente de la memoria disponible, no un defecto del candidato. Los pasos Prisma del prebuild pasaron en ambas corridas; la afirmación de «3 aserciones de Prisma que fallan también en main» sigue sin reproducirse en esta rama.

### Bloqueos vigentes

- **B2 (Supabase QA sin acceso):** Bloques 2 y 4 NOT RUN; EXPLAIN en QA NOT RUN; ninguna migración del Bloque 3 aplicada ni verificada en base de datos; checks SQL de QA NOT RUN.
- **Regresión contra main: NOT RUN** — no hay checkout de main en este entorno; la comparación es solo contra la línea base de la rama (§7.1 del baseline-report).
- **Render físico / cámara: NOT RUN** — sin dispositivo físico ni impresora; escaneo QR con cámara física sigue pendiente.
- **Certificación autenticada en QA: 0/23** sin cambios; cobertura funcional local 22/23 sin cambios.
- Sin merge, despliegue, producción, Stripe Live ni gasto adicional. PR #778 sigue en borrador. Commit de cierre de esta ronda: `docs(inventory): boundary 148 + progress report cierre ronda 3` (SHA en el historial de la rama).
