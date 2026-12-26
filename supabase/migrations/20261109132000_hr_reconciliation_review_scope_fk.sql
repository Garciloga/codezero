-- Defence in depth: review rows cannot reference evidence of another
-- case or organization, even if a privileged caller bypasses the API.
alter table public.hr_contract_reconciliation_evidence
 add constraint hr_recon_evidence_org_case_id_unique
 unique(organization_id,case_id,id);

alter table public.hr_contract_reconciliation_action_reviews
 drop constraint hr_review_evidence_fk;

alter table public.hr_contract_reconciliation_action_reviews
 add constraint hr_review_evidence_org_case_fk
 foreign key(organization_id,case_id,evidence_id)
 references public.hr_contract_reconciliation_evidence(organization_id,case_id,id);
