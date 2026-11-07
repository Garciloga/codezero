-- Completa la protección contra mutación por TRUNCATE (incluido service_role).
-- Las tres evidencias siguen siendo append-only; recuperación administrativa debe restaurarse como copia controlada.
CREATE TRIGGER tt_mx_notices_no_truncate BEFORE TRUNCATE ON public.tt_mx_attendance_notices
 FOR EACH STATEMENT EXECUTE FUNCTION codezero_private.tt_mx_reject_modification();
CREATE TRIGGER tt_mx_ack_no_truncate BEFORE TRUNCATE ON public.tt_mx_attendance_acknowledgements
 FOR EACH STATEMENT EXECUTE FUNCTION codezero_private.tt_mx_reject_modification();
CREATE TRIGGER tt_mx_exports_no_truncate BEFORE TRUNCATE ON public.tt_mx_inspection_exports
 FOR EACH STATEMENT EXECUTE FUNCTION codezero_private.tt_mx_reject_modification();
