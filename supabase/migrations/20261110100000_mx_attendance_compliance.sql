-- Garciloga: evidencia electrónica de asistencia, avisos y exportaciones inmutables.
-- Cumplimiento preparatorio. No certifica a la STPS ni acredita por sí solo un acuerdo laboral.
CREATE TABLE IF NOT EXISTS public.tt_mx_attendance_notices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL,
 notice_text text NOT NULL CHECK (char_length(notice_text) BETWEEN 50 AND 8000),
 notice_sha256 text NOT NULL CHECK (notice_sha256 ~ '^[a-f0-9]{64}$'),
 issued_by uuid NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (organization_id, id)
);
CREATE INDEX IF NOT EXISTS tt_mx_attendance_notices_latest
 ON public.tt_mx_attendance_notices (organization_id, issued_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS public.tt_mx_attendance_acknowledgements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL,
 notice_id uuid NOT NULL,
 employee_id uuid NOT NULL,
 accepted_by uuid NOT NULL,
 notice_sha256 text NOT NULL CHECK (notice_sha256 ~ '^[a-f0-9]{64}$'),
 accepted_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (notice_id, employee_id),
 FOREIGN KEY (organization_id, notice_id) REFERENCES public.tt_mx_attendance_notices (organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id, employee_id) REFERENCES public.tt_employees (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS tt_mx_attendance_ack_org_employee
 ON public.tt_mx_attendance_acknowledgements (organization_id, employee_id, accepted_at DESC);

CREATE TABLE IF NOT EXISTS public.tt_mx_inspection_exports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL,
 from_date date NOT NULL,
 to_date date NOT NULL,
 csv_content text NOT NULL,
 csv_sha256 text NOT NULL CHECK (csv_sha256 ~ '^[a-f0-9]{64}$'),
 pdf_content_base64 text NOT NULL,
 pdf_sha256 text NOT NULL CHECK (pdf_sha256 ~ '^[a-f0-9]{64}$'),
 row_count integer NOT NULL CHECK (row_count >= 0 AND row_count <= 20000),
 generated_by uuid NOT NULL,
 generated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (to_date >= from_date AND to_date <= from_date + 92)
);
CREATE INDEX IF NOT EXISTS tt_mx_inspection_exports_org
 ON public.tt_mx_inspection_exports (organization_id, generated_at DESC);

-- Solo la API con autenticación y service_role puede generar evidencias.
REVOKE ALL ON public.tt_mx_attendance_notices, public.tt_mx_attendance_acknowledgements, public.tt_mx_inspection_exports FROM anon, authenticated;
GRANT SELECT ON public.tt_mx_attendance_notices, public.tt_mx_attendance_acknowledgements, public.tt_mx_inspection_exports TO authenticated;
ALTER TABLE public.tt_mx_attendance_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tt_mx_attendance_acknowledgements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tt_mx_inspection_exports ENABLE ROW LEVEL SECURITY;

CREATE POLICY tt_mx_notices_read ON public.tt_mx_attendance_notices
 FOR SELECT TO authenticated USING (codezero_private.tt_is_member(organization_id));
CREATE POLICY tt_mx_ack_read ON public.tt_mx_attendance_acknowledgements
 FOR SELECT TO authenticated USING (codezero_private.tt_is_admin(organization_id) OR codezero_private.tt_is_self(organization_id, employee_id));
CREATE POLICY tt_mx_exports_read ON public.tt_mx_inspection_exports
 FOR SELECT TO authenticated USING (codezero_private.tt_is_admin(organization_id));

CREATE OR REPLACE FUNCTION codezero_private.tt_mx_reject_modification()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $guard$
BEGIN
 RAISE EXCEPTION 'IMMUTABLE_MX_COMPLIANCE_EVIDENCE';
END;
$guard$;
CREATE TRIGGER tt_mx_notices_immutable BEFORE UPDATE OR DELETE ON public.tt_mx_attendance_notices
 FOR EACH ROW EXECUTE FUNCTION codezero_private.tt_mx_reject_modification();
CREATE TRIGGER tt_mx_ack_immutable BEFORE UPDATE OR DELETE ON public.tt_mx_attendance_acknowledgements
 FOR EACH ROW EXECUTE FUNCTION codezero_private.tt_mx_reject_modification();
CREATE TRIGGER tt_mx_exports_immutable BEFORE UPDATE OR DELETE ON public.tt_mx_inspection_exports
 FOR EACH ROW EXECUTE FUNCTION codezero_private.tt_mx_reject_modification();
