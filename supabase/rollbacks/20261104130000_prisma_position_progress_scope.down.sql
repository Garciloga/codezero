-- QA only. Removes the additive Phase 5 function; no data is touched.
drop function if exists public.prisma_position_progress_scope(uuid,uuid,text);
