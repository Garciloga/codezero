-- Revierte 20261114130000_internal_missions_enterprise_base.sql (borrador).
-- commercial_audit_log es append-only por diseño: las filas de auditoría de internal_missions se conservan.
drop trigger if exists included_enterprise_base_contract on public.organization_contracts;
drop trigger if exists included_enterprise_base_subscription on public.organization_module_subscriptions;
drop function if exists codezero_private.included_enterprise_base_from_contract();
drop function if exists codezero_private.included_enterprise_base_from_subscription();
drop function if exists codezero_private.sync_included_enterprise_base(uuid,text);
-- Solo se borra lo que esta inclusión creó; ningún otro derecho ni suscripción se toca.
delete from public.organization_module_entitlements where entitlement_key='internal_missions'
 and sources <@ array['included:enterprise-base','internal_missions:included'];
delete from public.organization_module_subscriptions where module_key='internal_missions' and source='included';
delete from public.commercial_modules where key='internal_missions' and not exists(
 select 1 from public.organization_module_subscriptions s where s.module_key='internal_missions');
