-- QA/disposable rollback for 20261031080000_prisma_season_attempts.sql.
-- DESTRUCTIVE: drops stored season attempts. Never run in production without an owner order
-- and a verified backup; prefer disabling CODEZERO_PRISMA_SEASONS (feature flag) instead.
revoke execute on function public.prisma_season_attempt_store(uuid,text,text,bigint,jsonb) from service_role;
drop function if exists public.prisma_season_attempt_store(uuid,text,text,bigint,jsonb);
drop table if exists codezero_private.prisma_season_attempts;
