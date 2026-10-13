# Garciloga · Auditoría efectiva de permisos de perfil · 5/5 local

**Fecha de captura:** 12/oct/2026 (CDMX). **Entorno:** Supabase Studio CLI `127.0.0.1:54323`, esquema PostgreSQL QA LOCAL reconstruido; **solo lectura de catálogos**. Evidencia aportada por el propietario, sin usuario real, tokens ni secretos.

## Resultado observado

Consulta generada por `node scripts/garciloga-local-effective-privileges.mjs | Set-Clipboard`, pegada únicamente en SQL Editor local:

| Columna de `public.profiles` | Existe rol authenticated | Existe tabla y columna | RLS habilitado | `authenticated_may_update` | Diagnóstico |
|---|---|---|---|---|---|
| `plan_name` | true | true | true | false | `NO_DIRECT_UPDATE_GRANT_NEEDS_E2E` |
| `role` | true | true | true | false | `NO_DIRECT_UPDATE_GRANT_NEEDS_E2E` |
| `status` | true | true | true | false | `NO_DIRECT_UPDATE_GRANT_NEEDS_E2E` |
| `stripe_customer_id` | true | true | true | false | `NO_DIRECT_UPDATE_GRANT_NEEDS_E2E` |
| `stripe_subscription_id` | true | true | true | false | `NO_DIRECT_UPDATE_GRANT_NEEDS_E2E` |

**Dictamen:** **5/5 permisos directos efectivos de UPDATE denegados para el rol authenticated en esas columnas del entorno local**. La consulta detectó roles/tabla/columnas presentes y RLS habilitado. Todos los `e2e_certified=false` y `production_approved=false`.

**Límites:** `has_column_privilege` no comprueba rutas `SECURITY DEFINER`, grants a otras identidades, permisos especiales, exfiltración de datos, eficacia de aislamiento RLS ni llamadas reales desde cliente. Tampoco prueba seguridad de Supabase hospedado ni paridad productiva. No autorizar certificación o clientes.

## Siguiente secuencia

1. Revisar `.env.local` aislado y preflight local antes de levantar app Next.js, **sin mostrar las claves**. La aplicación usa variables `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; nunca reutilizar claves alojadas.
2. Preparar credenciales y dos identidades **ficticias** (correos `example.invalid`), con confirmaciones interceptadas en Inbucket; usar contraseñas únicas de QA.
3. Validar en E2E registro, trigger de perfil/uso, confirmación en Inbucket, login, recuperación de contraseña, sesiones y protección de rutas.
4. Probar RLS y no escalación con dos usuarios y dos organizaciones ficticias; tickets y academia sin grants indebidos.
5. Diagnosticar estabilidad de Vector separadamente, sin enviar logs con secretos.

**Estado global:** 15/15 contratos de esquema `PRESENT_NEEDS_E2E`; 5/5 columnas sensibles sin UPDATE directo, **0/8 piloto E2E, 0/17 comercial E2E**, producción sin aprobar, PR en borrador, ninguna operación cloud/pagos.
