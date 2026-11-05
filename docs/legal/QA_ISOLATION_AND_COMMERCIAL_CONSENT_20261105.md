# QA · Separación multiempresa y consentimiento contractual
**2026-11-05 · PR #586** · Rama `feat/legal-trust-p0-20261105`

## Aislamiento autenticado (base de datos QA)

**Entorno:** Supabase `garciloga-qa` (`lfbviwinvgcydgcpfezp`). Las tablas de candidatos y ausencias estaban vacías al inicio. Se usaron dos cuentas existentes de prueba, cada una propietaria de una organización diferente, sin extraer perfiles personales.

Para cada ensayo, se empleó una transacción `BEGIN ... ROLLBACK`:
1. Se escogieron dos integrantes de empresas distintas desde las membresías activas de QA.
2. Se insertaron filas de prueba con UUID efímeros y nombres de ejemplo en organizaciones distintas.
3. Se estableció `request.jwt.claim.sub` de cada actor y `SET LOCAL ROLE authenticated`.
4. Se comprobó el conteo de datos propios y ajenos visibles mediante SELECT sujeto a RLS.
5. Se ejecutó `ROLLBACK`; se verificó que las tablas volvieran a cero filas.

### Resultado real
| Prueba QA | Actor A | Actor B |
| --- | --- | --- |
| `talent_candidate_documents`: propios | 1 | 1 |
| `talent_candidate_documents`: otra empresa | 0 | 0 |
| `talent_candidate_profiles`: propios | 1 | 1 |
| `talent_candidate_profiles`: otra empresa | 0 | 0 |
| `business_ops_absences`: propias | 1 | 1 |
| `business_ops_absences`: otra empresa | 0 | 0 |
| `business_ops_absences.note`: permiso SELECT para authenticated | false | false |

Resultado de limpieza posterior: 0 documentos de candidatos, 0 perfiles Talent, 0 candidatos, 0 vínculos de acceso y 0 ausencias sintéticas. No se insertaron objetos en Supabase Storage ni se enviaron datos a Stripe.

**Interpretación:** en estos escenarios controlados, la lectura bajo RLS bloquea accesos entre las dos empresas y el endurecimiento de la columna `note` opera en QA. La prueba NO es un E2E HTTP ni verifica descargas de archivos reales, sesiones en navegador, revocaciones, concurrencia ni todos los roles.

## Prueba adicional: borrado cruzado de CV en QA
Se repitieron los expedientes sintéticos en una nueva transacción reversible. Con el rol `authenticated` y la identidad del candidato A:
- Borrar mediante `DELETE` el documento del candidato B (otra empresa): **0 filas afectadas**.
- Borrar el documento propio A: **1 fila afectada**.
- Al consultar con el actor B, su documento permanecía presente: **1 fila**.
- Se realizó `ROLLBACK`; no hubo modificaciones persistentes.

Esto demuestra que la política de eliminación de metadatos bloqueó el intento cruzado en el escenario probado. No certifica todavía Storage, enlaces prefirmados o la API HTTP real.

## Contratación comercial — corrección de consentimiento
- `app/teams/[organizationId]/ampliar/modules-checkout.tsx`: checkbox no preseleccionado, enlaces a términos y reembolsos, renovación mensual explícita. Cada cambio de selección o cotización invalida la aceptación previa. La cotización preliminar no exige aceptación; el cobro o cambio definitivo sí.
- `app/api/commercial/checkout/route.ts`: rechazo `TERMS_ACCEPTANCE_REQUIRED` si falta aceptación.
- `app/api/commercial/change/route.ts`: rechazo si `confirm:true` y no hay aceptación; el modo de cotización no muta la suscripción.
- `lib/commercial-billing-server.ts`: guarda versión y fecha de aceptación en metadatos de un nuevo checkout de Stripe; defensa adicional antes de aplicar cambios contractuales.
- `tests/commercial-checkout-consent-20261105.test.mjs`: contratos del código; incluido en `npm run test:legal-trust`.

## Pendiente de cierre
1. **Verificado:** Vercel Preview `dpl_2zyop23kE3v6a5eSbBtNAgzzG1Lv` (SHA de código `381aafd`) terminó **READY** y ejecutó `test:legal-trust` antes de compilar Next. Los 17 tests del conjunto (14 previos y 3 de consentimiento comercial) pasaron. Los commits posteriores solo actualizaron esta evidencia; no cambiaron código de aplicación.
2. Hacer pruebas HTTP autenticadas entre dos organizaciones, candidatos y roles, con carga/descarga real y revocación en entornos de prueba.
3. Validar accesibilidad, traducciones y flujo de cambio modular en Stripe Test. Los metadatos de aceptación de cambios a suscripciones existentes requieren diseño de auditoría durable adicional.
4. **QA-only:** la restricción de columna `business_ops_absences.note` está aplicada en QA, pero no en producción. No adelantarla a la UI desplegada.
5. Revisar todos los otros checkouts heredados de Garciloga y Talent antes de declarar uniformidad contractual.
6. Resolver fallos de GitHub Actions si se obtienen sus logs; no sustituir las pruebas de seguridad autenticadas por estados READY.

No se ha fusionado el PR ni modificado suscripciones reales.
