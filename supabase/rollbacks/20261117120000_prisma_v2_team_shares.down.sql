-- Rollback de 20261117120000_prisma_v2_team_shares.sql. Borra permisos y bitácora: solo QA.
drop function if exists public.prisma_v2_team_results(uuid,uuid);
drop function if exists public.prisma_v2_team_share_status(uuid,text);
drop function if exists public.prisma_v2_team_share_manage(uuid,uuid,text,boolean);
drop table if exists codezero_private.prisma_v2_team_access_audit;
drop table if exists codezero_private.prisma_v2_team_shares;
