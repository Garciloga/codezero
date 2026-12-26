-- A QR may be used by many employees, but not more than once per employee,
-- including concurrent requests with different idempotency keys.
create unique index if not exists tt_presence_shield_employee_one_use_per_qr
 on public.tt_presence_shield_evidence(employee_id,challenge_token)
 where result='VERIFIED' and challenge_token is not null;
