-- BORRADOR · NO ES UNA MIGRACIÓN · no aplicar sin autorización expresa de Isaac.
-- Motivo: el asesor de Supabase marca dos políticas permisivas de SELECT para
-- `authenticated` en public.learning_practice_submissions
-- (training_submission_read y project_delegated_submission_read). Postgres las
-- evalúa ambas por fila. Unirlas con OR da exactamente el mismo acceso con una
-- sola evaluación. Toca RLS existente, por eso queda fuera de supabase/migrations.
--
-- Definiciones leídas de producción el 11 oct 2026 (pg_policies). Antes de
-- aplicar, volver a compararlas: si alguna cambió, este archivo ya no vale.
begin;
drop policy training_submission_read on public.learning_practice_submissions;
drop policy project_delegated_submission_read on public.learning_practice_submissions;
create policy submission_read on public.learning_practice_submissions
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from codezero_private.organization_access a
      where a.organization_id = learning_practice_submissions.organization_id
        and a.target_id = learning_practice_submissions.user_id
        and a.viewer_id = (select auth.uid())
    )
    or exists (
      select 1 from public.learning_project_review_participants p
      where p.submission_id = learning_practice_submissions.id
        and p.user_id = (select auth.uid())
    )
  );
commit;
-- Verificación sugerida en sandbox: con tres usuarios sintéticos (autor, líder
-- con organization_access, revisor delegado) y un cuarto sin relación, el
-- conteo visible de filas debe ser idéntico antes y después.
