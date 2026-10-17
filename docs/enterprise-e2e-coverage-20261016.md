# Garciloga · Matriz mínima de 35 escenarios E2E empresariales

**Fecha:** 2026-10-16. **Alcance:** QA empresarial, no lanzamiento. **Fuente de verdad:** PR #129 y pruebas asociadas a cada SHA. Esta es una **línea base de cobertura propuesta**, no prueba de que 35 escenarios basten para certificar producción.

**Definición de E2E aceptado:** navegación o API real desde el cliente hasta servicios reales de QA, con identidades auténticas, assertions observables, evidencia y rollback/limpieza. Pruebas SQL, unitarias, mocks HTTP y compilaciones se reportan por separado.

**Estado global a este corte:** 0 de 35 escenarios E2E certificados completos. La preview ha pasado 14 de 15 checks HTTP públicos, seis pruebas SQL RLS adicionales y cuatro pruebas SQL previas de aceptación. Supabase Auth responde 200, RPC privilegiada y perfiles anónimos devuelven 401; esto **no** equivale a un login E2E con cookies. Bloqueo P0: credencial de servidor QA inválida (issue #130).

| Frente | Casos E2E mínimos por implementar y certificar | Estado |
|---|---|---|
| 1 Identidad | ID-01 registro→confirmación→login; ID-02 recuperación→sesión→logout; ID-03 crear organización→membresía→rol→denegación | Pendientes |
| 2 RR. HH. | HR-01 empleado→expediente→edición; HR-02 CSV/Excel→preview→importación validada; HR-03 alta/traspaso/baja→auditoría→evento de licencia | Pendientes |
| 3 CRM | CRM-01 lead→oportunidad→pipeline; CRM-02 actividad→tarea→seguimiento; CRM-03 cuenta→Customer Health→renovación | Pendientes |
| 4 Facturación | BILL-01 Checkout **Stripe Test**→suscripción; BILL-02 webhook firmado→idempotencia→conciliación; BILL-03 upgrade/cancelación→licencias→renovación | Pendientes |
| 5 Soporte | SUP-01 ticket→clasificación→respuesta; SUP-02 prioridad/SLA→agente→cierre; SUP-03 adjunto privado→auditoría→aislamiento cliente | Pendientes |
| 6 Portal público | PUB-01 landing→páginas públicas→metadatos; PUB-02 demo guiada→navegación; PUB-03 móvil 390px→accesibilidad→sin errores JS | Los tres cuentan con cobertura funcional real favorable, **pero ninguno certificado** porque /api/health=503 y el runner agrupado aún es inestable |
| 7 Integraciones | INT-01 webhook entrante→firma→evento; INT-02 workflow→reintento→idempotencia; INT-03 credencial rota→diagnóstico→recuperación | Pendientes |
| 8 Notificaciones | NOT-01 evento→bandeja→leído; NOT-02 correo de prueba→plantilla→estado; NOT-03 preferencias→deduplicación→reintento | Pendientes |
| 9 BI | BI-01 consolidado→dashboard; BI-02 período/segmento→filtros aislados; BI-03 métricas→CSV/XLSX→validación de cifras | Pendientes |
| 10 Infraestructura | OPS-01 readiness real→dependencias; OPS-02 preview protegida→smoke→logs; OPS-03 fallo controlado→recuperación/latencia | Pendientes (HTTP parcial) |
| Transversales | X-01 dos empresas sin filtración; X-02 roles cruzados a todos los módulos; X-03 webhook/cobro no autorizado; X-04 Chromium/Firefox/WebKit; X-05 limpieza de fixtures y auditoría | **X-04 con pruebas reales de visitante 42/42 PASS en tres motores**, no certificado integral por salud de QA 503; X-01/02/03/05 pendientes (SQL parcial) |

## Gates para pasar cada caso

1. **QA operativa:** `GET /api/health` responde 200 y `database:true`. La clave de servidor debe ser del proyecto `lfbviwinvgcydgcpfezp`. Nunca copiar la clave de producción.
2. **Ejecución real:** UI/cookies o API funcional en preview protegida con actores reales de prueba. No extrapolar de mocks.
3. **Aislamiento:** impedir acceso de usuario/rol/tenant ajenos en toda operación sensible.
4. **Sin cobros/envíos reales:** Stripe Test aislado y correo a sumidero de pruebas o dominio verificado apropiado.
5. **Evidencia:** resultado por caso, SHA exacto, ambiente, logs, capturas en navegador, limpieza de datos.
6. **Gobernanza:** no fusionar PR #129 en PR #76 ni desplazar producción sin revisión y aprobación.

## Últimos resultados de conectividad pública Supabase QA

Pruebas HTTP reales del 16/10/2026 con publishable key QA:
- `GET /auth/v1/health`: **200** — servicio Auth disponible.
- `GET /rest/v1/profiles?select=id&limit=1`: **401**, código 42501 — acceso anónimo negado (por permisos; no prueba por sí sola de RLS entre empresas).
- `POST /rest/v1/rpc/accept_company_invitation`: **401**, código 42501 — ejecución anónima negada.
- `GET /rest/v1/levels?select=id&limit=1`: **401**, código 42501 — posible restricción prevista del catálogo; revisar UX antes de clasificar fallo.
- No se generaron usuarios de prueba persistentes ni sesiones de email/password en esta verificación. Un intento de crear identidades efímeras fue detenido por controles de seguridad de herramientas y no se ejecutó; se confirmó cero cuentas QA de prueba después.

**Artefacto reproducible:** `scripts/enterprise-qa-auth-probes.mjs`; pruebas de contrato simuladas de su intérprete en `tests/enterprise-qa-auth-probes.test.mjs`. No afirmarlas como navegador.

Referencias: [PR #129](https://github.com/Garciloga/codezero/pull/129) · [Issue #130](https://github.com/Garciloga/codezero/issues/130) · [Informe QA](docs/enterprise-qa-integration-20261016.md)

## Corte adicional de QA pública — navegador real, 16 de octubre de 2026

**La certificación integral sigue en 0/35**, porque continúa fallando el gate obligatorio `/api/health` → HTTP 503 (Issue #130), y aún faltan recorridos de Auth empresarial. No computar como completado ninguno de los 35 escenarios por separado hasta resolver los gates.

**PUB-01 · Cobertura funcional real favorable:** Chrome/Chromium 151 con Playwright 1.62.1 visitó 8 páginas (`/`, `/login`, `/pricing`, `/terms`, `/privacy`, `/companies`, `/programas`, `/contact`). **8/8 HTTP 200** y 8/8 con título, descripción, URL canónica por ruta, OpenGraph y Twitter card correctos. Se usó la preview SSO protegida de Vercel y se verificó el hostname de QA.

**PUB-02 · Cobertura funcional real favorable:** en `/companies`, los botones **Competencias**, **Organigrama**, **Antes y después** alternan correctamente su `aria-pressed` e información de ejemplo. Los tres botones recibieron foco y respondieron a la tecla Enter en viewport de **390px**. El formulario empresarial con datos enteramente ficticios redirigió por método GET a `/contact` con los parámetros previstos; **no se enviaron correos, no hubo cobros ni persistencia de datos empresariales**.

**PUB-03 · Cobertura automatizada real favorable (parcial):** en los anchos **320, 360, 390 y 412px**, las cuatro páginas `/`, `/login`, `/pricing` y `/companies` pasaron **16/16** inspecciones sin desbordamiento horizontal y con HTTP 200. axe-core 4.11.1 detectó **cero violaciones automáticas** de etiquetas WCAG 2.0/2.1 A/AA en las cuatro páginas a 390px y en la demo de empresas de escritorio. Un recorrido previo registró **cero excepciones JavaScript no controladas**. No se han cubierto todavía pruebas manuales exhaustivas de lectores de pantalla y navegación asistiva.

**Robustez del runner:** el script nuevo `scripts/enterprise-qa-public-acceptance.mjs` incorpora estas comprobaciones, modo segmentado `QA_PUBLIC_SUITE=metadata|demo|mobile`, validación estricta del host QA, registros diferenciados y **gate global de base de datos**. Las ejecuciones directas de navegación, demo, teclado, responsividad y axe fueron satisfactorias, pero el intento de ejecutarlas conjuntamente provocó cierres inesperados de Chromium durante la sesión temporal. **La suite consolidada NO está aprobada.** No atribuir ese problema automáticamente a la aplicación: el entorno efímero quedó detenido y todavía falta reproducirlo en un runner estable. El workflow manual `.github/workflows/enterprise-qa-e2e.yml` ya permite disparar cada grupo separadamente, condicionado a secretos de acceso autorizados y capacidad GitHub Actions.

**Aislamiento:** nunca apuntar este runner a producción; SSO continúa activo. Se revocó el enlace compartido temporal y no se instaló ninguna clave privilegiada nueva. Se trabajó solo en la rama QA y no se desplegó la nueva suite sobre la aplicación, porque el sitio ya tenía un deployment READY para las comprobaciones reales del ciclo.

## Constancias de verificación QA pública independientes — 16 oct 2026, tarde

Documento de evidencia: [cinco constancias limitadas de QA](./qa-certificaciones-independientes-20261016.md). Resultado acumulado de **90/90 verificaciones funcionales por alcance**: público/SEO 14/14; demo 6/6; móvil y axe 23/23; tres navegadores 42/42; denegaciones HTTP de visitantes 5/5. Hay rutas repetidas entre matrices; el resultado **NO significa 90 flujos únicos, ni 35 casos empresariales aprobados**.

**El denominador empresarial se mantiene 0/35**: se conserva el gate obligatorio de `/api/health=200`, que actualmente sigue HTTP 503 `database:false`, y no se ejecutaron los recorridos autenticados, tenant-to-tenant, Stripe Test y notificaciones correspondientes. Las constancias por alcance QA público son separadas y no sustituyen la certificación empresarial. La preview probada tiene aplicación SHA `3dfd566e0b68b511e21bff1a4dd967431d4dd9cf`; los scripts y documentos se versionaron posteriormente en PR #129 Draft, sin nuevo despliegue.
