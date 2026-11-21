-- BORRADOR — NO APLICAR sin certificación y aprobación explícita del propietario.
-- Guardado fuera de supabase/migrations/ a propósito: ningún `db push` ni despliegue lo ejecuta.
-- Registra los planes Garciloga 360° aprobados (OWNER-APPROVAL-2026-11-20) como módulos base por seat,
-- para que el webhook de PRUEBA (/api/garciloga-360/test-webhook) pueda registrar suscripciones de
-- Stripe Test mediante public.commercial_apply_stripe_item y derivar derechos plan360_<plan> con
-- public.commercial_recompute_entitlements. Aditivo: no cambia contratos, precios ni suscripciones.
begin;
insert into public.commercial_modules(key,product,kind,flow,seat_based,entitlement_keys,active,catalog_version) values
 ('plan360_core','company','base','commercial-v1',true,'{plan360_core}',true,'garciloga-360-proposal-2026-11-19'),
 ('plan360_workforce','company','base','commercial-v1',true,'{plan360_workforce}',true,'garciloga-360-proposal-2026-11-19'),
 ('plan360_growth','company','base','commercial-v1',true,'{plan360_growth}',true,'garciloga-360-proposal-2026-11-19'),
 ('plan360_complete_360','company','base','commercial-v1',true,'{plan360_complete_360}',true,'garciloga-360-proposal-2026-11-19')
on conflict (key) do nothing;
commit;
-- Reversión: delete from public.commercial_modules where key like 'plan360\_%' and not exists
--   (select 1 from public.organization_module_subscriptions s where s.module_key=commercial_modules.key);
