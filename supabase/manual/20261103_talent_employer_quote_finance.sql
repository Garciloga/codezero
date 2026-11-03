-- Talent employer B2B: explicit monetary terms before accepting a proposal.
-- Values are amounts BEFORE Stripe-calculated taxes; no invoice or payment is represented here.
begin;
alter table public.talent_employer_requests
 add column if not exists quoted_fee_cents bigint
   check (quoted_fee_cents is null or quoted_fee_cents between 1 and 999999999999),
 add column if not exists quoted_currency text
   check (quoted_currency is null or quoted_currency in ('MXN','USD')),
 add column if not exists quoted_fee_model text
   check (quoted_fee_model is null or quoted_fee_model in ('fixed','success','retainer','hybrid'));
commit;
