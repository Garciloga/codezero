-- QA advisor: cover standalone branch foreign keys with tenant-safe indexes.
create index if not exists tt_presence_settings_branch_fk_idx on public.tt_presence_settings(branch_id);
create index if not exists tt_presence_challenges_branch_fk_idx on public.tt_presence_challenges(branch_id);
create index if not exists tt_presence_checks_branch_fk_idx on public.tt_presence_checks(branch_id);
