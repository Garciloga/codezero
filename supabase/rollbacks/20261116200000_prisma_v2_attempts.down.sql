-- Rollback de 20261116200000_prisma_v2_attempts.sql. Borra las partidas guardadas: solo QA.
drop function if exists public.prisma_v2_attempt_store(uuid,text,text,bigint,jsonb);
drop table if exists codezero_private.prisma_v2_attempts;
drop function if exists codezero_private.prisma_v2_attempts_guard();
drop function if exists codezero_private.prisma_v2_attempts_no_delete();
