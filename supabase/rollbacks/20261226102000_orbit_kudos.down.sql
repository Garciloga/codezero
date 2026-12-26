-- Reversa de 20261226102000. Primero revertir la app. Borra los kudos y su bitácora: respaldar antes si ya se usaron.
-- No toca orbit_skill_endorsements ni el consentimiento.
drop function if exists public.orbit_kudos_act(uuid, uuid, uuid, text, text);
drop function if exists public.orbit_give_kudos(uuid, uuid, uuid, text, text, uuid);
drop table if exists public.orbit_kudos_events;
drop table if exists public.orbit_kudos;
drop function if exists public.orbit_kudos_guard();
drop function if exists public.orbit_kudos_append_only();
