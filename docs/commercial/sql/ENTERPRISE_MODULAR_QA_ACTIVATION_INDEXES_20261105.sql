-- QA ONLY: added after Supabase advisors found unindexed foreign keys.
CREATE INDEX IF NOT EXISTS enterprise_modular_qa_activation_owner_fk_idx
 ON public.enterprise_modular_qa_activations(approved_by);
CREATE INDEX IF NOT EXISTS enterprise_modular_qa_cert_catalog_fk_idx
 ON public.enterprise_modular_qa_certifications(catalog_key);
CREATE INDEX IF NOT EXISTS enterprise_modular_qa_cert_owner_fk_idx
 ON public.enterprise_modular_qa_certifications(certified_by)
 WHERE certified_by IS NOT NULL;
