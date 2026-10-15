# FAST TRACK · ciclo 2 · formación y diplomas integrados · 15 octubre 2026

Continuación en la misma rama/PR #101 sobre remoto `2f424bd7b5d98464abd6eb0e522672d0a5ee017a`, sin crear otro PR ni alterar las ramas fuente.

## Cambios reales del ciclo 2
- Integrados runtime y pruebas de PR97 `f2e377f0c948d4a30778b0b91beedea56794df51`: emisor de diplomas compartido, ID de nivel QA, contrato legacy preservado, validación de respuesta y fallo opcional que no revierte una evaluación guardada.
- Integrados runtime/pruebas de PR98 `36dc18cdfa8dd07a17c59c5775a0f3486adaebd4`: asignaciones, entregas, historial/feedback, revisión y cola manager; campos conservados ante errores y nueva entrega sin sobrescribir la anterior.
- Defecto nuevo reproducido y corregido: rúbricas vacías o duplicadas se convertían a cero/primer valor en alumno y manager. Lectura compartida exige una opción canónica explícita 0–4 por competencia; rechaza File y catálogo mal formado. Dos pruebas de ruta fallaban antes, ahora pasan; cuatro grupos adicionales del parser aprobados.
- Mezcla de traducciones conserva las 35 claves Auth de cada idioma y agrega las de formación; las pruebas de integración detectaron la pérdida durante la primera combinación.
- Preflight focal de contratos de formación; usa catálogo QA solo metadatos y falla ante faltantes. No acredita E2E.
- Ejecutor HTTP de formación ya no necesita Playwright en modo HTTP_ONLY y admite CODEZERO_NEXT_WEBPACK=1 para entornos con dependencias enlazadas.

## Validación integrada y límites
`npm test`: **559/559 PASS**, cero omitidas; incluye las pruebas PostgreSQL PGlite y SDK HTTP de diplomas. `npm run build -- --webpack`: **PASS**, compilación y TypeScript. Las pruebas anteriores no se suman como funcionalidades nuevas.
El recorrido HTTP usa Next real con Auth/REST ficticios; no demuestra RLS del recorrido ni sesiones cloud. El chequeo `node scripts/qa-training-contract-check.mjs tests/fixtures/qa-training-metadata.json` devuelve exit1 esperado: **6 tablas, 5 columnas y 4 firmas RPC mínimas faltantes** en QA. La aplicación de estas dependencias sigue pendiente; no hay nuevo piloto certificado ni nuevas pruebas de correo.

## Siguiente bloque concreto
Conciliar y probar en QA el SQL existente de formación y su catálogo, empezando por refuerzo common-communication, sin importar módulos semanales. Preservar revisión de 9 argumentos y las tablas runs/votes requeridas por las páginas. Para Auth/API E2E hará falta un entorno separado con configuración servidor QA apropiada; el piloto Auth actual sigue sin clave administrativa por diseño. No sustituirla por credenciales de producción ni relajar la guarda para tapar errores.
Finanzas/Stripe TEST/PAC y CI remota mantienen los bloqueos del ciclo 1. Este conjunto sigue **Draft y fuera de Zona #76**; no se ha desplegado ni alterado producción. No se creó otro PR.

# Antecedente · ciclo 1 · integración Auth P0

Rama aislada `gpt-work/fast-track-auth-integration-20261015`, padre remoto PR #100 `3878f95f5afc3af4446f80336eab77f729e7eb2f`. Se verificaron todos los blobs de la copia base frente al árbol remoto. No modifica ramas del piloto, Claude, main ni Zona #76. Autodeploy de esta rama desactivado.

## Implementado y comprobado
- Formularios login/registro, petición de recuperación y contraseña nueva con POST y destino local sin query: evita credenciales en URL ante falta de hidratación. Los handlers permanecen intactos.
- Recuperado e integrado el refresco SSR de cookies de la rama de ACC-01/02 (`5fe7a54`); pruebas de cookies request/response, caché, errores y soporte de solo lectura.
- Guarda QA: rechazo de alias de credenciales privilegiadas (incluidos NEXT_PUBLIC), conexiones PostgreSQL alternativas y URLs con credenciales, ruta, query, fragmento o puerto.
- Consulta SQL reproducible de aislamiento entre dos tenants QA; no altera contratos ni aplica migraciones.

## Evidencia de este lote
- `npm test`: **451/451 PASS**; incluye 13 regresiones nuevas de formularios, SSR y aislamiento de configuración. No sumar las 438 heredadas como nuevas funciones.
- `npm run build -- --webpack`: **PASS**, incluye compilación y TypeScript. Turbopack local no admite el enlace externo de dependencias, por lo que se usó Webpack sin modificar configuración del producto.
- `node scripts/auth-native-ssr-check.mjs`: **4 comprobaciones HTTP SSR PASS**. Sin navegador ni sesión real: tres formularios POST y ausencia de formulario de contraseña ante enlace rechazado.
- `scripts/qa-tenant-read-isolation.sql`: **8 aserciones propias/cruzadas + 4 denegaciones anon PASS** ejecutadas en `garciloga-qa`; rollback y ausencia de fixtures verificados. Roles/claims SQL, no Auth E2E.
- No hay nueva certificación comercial, prueba de correo, navegador móvil, Stripe o CFDI por este lote.

## Cinco cuellos de botella comprobados y ruta crítica
1. Correo/Auth: ACC-04 real pendiente y entrega comercial/SMTP sin certificar; aprovechar preview de PR100 sin interferir con el otro ensayo.
2. Contratos QA: PR96 documenta 50 relaciones y 66 RPC distintas ausentes; priorizar solo dependencias de los recorridos del piloto, no aplicar todo el roadmap.
3. Aceptación multiempresa/E2E: lectura RLS SQL aprobada en este lote; faltan API, roles reales y recorridos completos. Invitaciones QA siguen limitadas por contrato a `@codezero.example.test`.
4. Finanzas obligatorias: candidato `draft/garciloga-finance-billing-20261013` en `c46fab75af7705a833b6b7439468257cd3ec8942`; conserva evidencia histórica, sin Stripe TEST/PAC integrado. No es producto financiero operativo.
5. CI/entrega: jobs de run38809280219 tienen steps vacíos; causa no demostrada. Anotaciones bloqueadas por lista de endpoints del conector. No reintentar a ciegas ni confundir Vercel practice-engine con codezero.

La constitución de empresa no bloquea desarrollo ni lanzamiento. Operación como persona física sujeta a obligaciones confirmadas; FIN-P0 sigue obligatorio. Notion FIN-08 incorpora consentimiento de recurrencia, aviso de renovación >=5 días naturales y cancelación inmediata conforme LFPC vigente, pendiente de implementación/verificación de extremo a extremo.

## Integración y siguiente ejecución
Este lote es candidato de integración dependiente de PR100, todavía fuera de Zona. Antes de release: E2E QA del conjunto exacto (confirmación, login, expiración/logout, recuperación), revisión de navegadores/móvil y controles remotos aplicables. Ninguna autorización de producción implícita.
Continuar primero con paridad mínima de contratos de piloto y flujo de soporte ya desarrollado; finanzas/Stripe TEST/PAC en línea independiente. No rehacer formularios ni consultar de nuevo fuentes históricas sin cambio relevante.

# Antecedente · ACC-04 · recuperación de acceso del piloto

Entrega: [PR #100](https://github.com/Garciloga/codezero/pull/100), Draft dependiente de la rama QA.

Rama `gpt-work/pilot-access-recovery-20261015`, basada en la vista previa QA de ACC-01/02. No modifica la rama ni la vista previa ensayada en el otro chat. Autodeploy deshabilitado.

Implementado: petición dedicada de recuperación y respuesta neutral, enlace al origen actual, formulario con prueba de recuperación real, identidad/token fijados para evitar cambiar contraseña de otra sesión, limpieza de URL, confirmación sólo tras respuesta efectiva del proveedor e invitación a iniciar sesión con la nueva contraseña. Reutiliza las defensas de PR #95 sin arrastrar sus otros módulos.

Decisión tomada: no autorizar recuperación con una sesión normal ni con un enlace de registro/invitación. No intercambiar dos veces el código PKCE que el SDK procesa al iniciar. Requisito de contraseña nueva: 12 caracteres, como la implementación de recuperación existente. Fin de sesión sólo local, sin prometer revocar otros dispositivos.

Piloto: 2/8 según el cierre ACC-01/02 en Notion. ACC-04 pendiente de correo, cambio real y login con contraseña nueva; no se contabilizan pruebas sintéticas como aceptación.

Pendiente ensayo: recuperación de cuenta QA ya verificada, rechazo del enlace reutilizado/inválido, rechazo de contraseña anterior y acceso con la nueva. Usar únicamente Supabase garciloga-qa, sin producción, Stripe, ramas Claude ni Zona de abordaje.

Verificación al final del bloque: 438 pruebas, lint TypeScript y compilación aprobados localmente. Incluye 44 pruebas de recuperación, con SDK real contra servidor sintético; no equivale a correo ni Auth QA reales. Sin navegador/móvil acreditados. Dependencias locales reutilizadas.

Siguientes tres pasos: disponer de Preview separada QA con retorno /reset-password autorizado, probar correo y cambio real y entrar con contraseña nueva comprobando el rechazo de la anterior. No se solicitan contraseñas por chat.

Preview separada: https://codezero-git-gpt-work-pilot-access-recovery-20261015-codezerov1.vercel.app/recover-access . Exclusivamente Supabase QA, sin clave administrativa; la guarda de compilación impide destinos o secretos privilegiados inesperados. No modifica la Preview de ACC-01/02/03.

Para el ensayo del propietario: añadir únicamente https://codezero-git-gpt-work-pilot-access-recovery-20261015-codezerov1.vercel.app/reset-password a Redirect URLs de Auth en garciloga-qa, conservando Site URL y las entradas usadas por el otro chat. Abrir /recover-access desde el mismo navegador que abrirá el correo; usar una cuenta QA ya verificada. No se necesita APK.
