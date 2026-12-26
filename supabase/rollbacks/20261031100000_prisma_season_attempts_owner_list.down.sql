-- QA/disposable rollback for 20261031100000_prisma_season_attempts_owner_list.sql (non-destructive: no data).
drop function if exists public.prisma_season_attempts_for_owner(uuid,integer);
