-- Bloque 2 · AC-04 · El simulador de situaciones usa el mismo contrato de intentos que los laboratorios.
-- Solo amplía el tipo permitido; no toca filas existentes. La vista de empresa sigue filtrando
-- activity_kind='tool_lab', así que las simulaciones no se mezclan con métricas de laboratorios.
alter table public.activity_attempts drop constraint if exists activity_attempts_activity_kind_check;
alter table public.activity_attempts add constraint activity_attempts_activity_kind_check
 check(activity_kind in('tool_lab','situation_sim'));
