-- QA ONLY: a signed module certification cannot be silently edited or removed.
CREATE OR REPLACE FUNCTION public.enterprise_modular_qa_certification_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'QA_CERTIFICATION_DELETE_FORBIDDEN';END IF;
 IF TG_OP='UPDATE' THEN
  IF OLD.certified THEN
   RAISE EXCEPTION 'QA_CERTIFICATION_ALREADY_FINAL';
  END IF;
  IF NEW.proposal_version IS DISTINCT FROM OLD.proposal_version OR
     NEW.proposal_key IS DISTINCT FROM OLD.proposal_key OR
     NEW.catalog_key IS DISTINCT FROM OLD.catalog_key OR
     NEW.catalog_version IS DISTINCT FROM OLD.catalog_version OR
     NEW.entitlement_keys IS DISTINCT FROM OLD.entitlement_keys OR
     NEW.certification_note IS DISTINCT FROM OLD.certification_note OR
     NOT NEW.certified OR NEW.certified_by IS NULL OR NEW.certified_at IS NULL
  THEN RAISE EXCEPTION 'QA_CERTIFICATION_ONLY_APPROVAL_ALLOWED'; END IF;
 END IF;
 RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.enterprise_modular_qa_certification_guard()
 FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS enterprise_modular_qa_certification_guard
 ON public.enterprise_modular_qa_certifications;
CREATE TRIGGER enterprise_modular_qa_certification_guard
 BEFORE UPDATE OR DELETE ON public.enterprise_modular_qa_certifications
 FOR EACH ROW EXECUTE FUNCTION public.enterprise_modular_qa_certification_guard();
