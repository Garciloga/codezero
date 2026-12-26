-- Garciloga Presence Shield: branch-scoped, opt-in GPS + rotating QR clock-in.
-- The initial radius is 50 m, configurable from 25 to 300 m per office.
-- No employee is force-enrolled by this migration; administrators explicitly enable a branch.
create table if not exists public.tt_presence_settings (
 organization_id uuid not null,
 branch_id uuid not null,
 enabled boolean not null default false,
 radius_meters integer not null default 50 check(radius_meters between 25 and 300 and radius_meters % 25=0),
 gps_accuracy_limit_meters integer not null default 35 check(gps_accuracy_limit_meters between 10 and 100),
 mode text not null default 'GPS_QR' check(mode='GPS_QR'),
 offline_policy text not null default 'PROVISIONAL_REVIEW' check(offline_policy='PROVISIONAL_REVIEW'),
 alerts_enabled boolean not null default true,
 updated_at timestamptz not null default now(),
 updated_by uuid,
 primary key(organization_id,branch_id),
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id) on delete cascade
);
create table public.tt_presence_shield_challenges (
 token uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 branch_id uuid not null,
 issued_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+ interval '90 seconds'),
 issued_by uuid not null,
 unique(organization_id,branch_id,token),
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id) on delete cascade,
 check(expires_at>issued_at and expires_at<=issued_at+interval '2 minutes')
);
create index tt_presence_shield_challenges_expires_idx on public.tt_presence_shield_challenges(expires_at);
create table public.tt_presence_shield_evidence (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 branch_id uuid not null,
 employee_id uuid not null,
 client_punch_id text not null check(client_punch_id ~ '^[A-Za-z0-9_-]{8,80}$'),
 challenge_token uuid,
 result text not null check(result in ('VERIFIED','PROVISIONAL','BLOCKED')),
 reason text not null check(length(reason) between 2 and 80),
 radius_meters integer not null check(radius_meters between 25 and 300),
 distance_meters integer check(distance_meters>=0),
 accuracy_meters integer check(accuracy_meters>=0),
 recorded_at_utc timestamptz not null,
 created_at timestamptz not null default now(),
 review_status text not null default 'NONE' check(review_status in ('NONE','PENDING','CONFIRMED','DISPUTED')),
 reviewed_by uuid,
 reviewed_at timestamptz,
 review_reason text check(length(review_reason)<=1500),
 unique(employee_id,client_punch_id),
 foreign key(organization_id,branch_id) references public.tt_branches(organization_id,id),
 foreign key(organization_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(organization_id,branch_id,challenge_token) references public.tt_presence_shield_challenges(organization_id,branch_id,token),
 check((result='PROVISIONAL' and review_status in ('PENDING','CONFIRMED','DISPUTED'))
  or (result<>'PROVISIONAL' and review_status='NONE')),
 check((review_status in ('CONFIRMED','DISPUTED'))=(reviewed_at is not null)),
 check((reviewed_at is null)=(reviewed_by is null))
);
create index tt_presence_shield_evidence_inbox_idx on public.tt_presence_shield_evidence(organization_id,review_status,created_at desc) where review_status='PENDING';
create index tt_presence_shield_evidence_employee_idx on public.tt_presence_shield_evidence(organization_id,employee_id,created_at desc);
alter table public.tt_presence_settings enable row level security;
alter table public.tt_presence_shield_challenges enable row level security;
alter table public.tt_presence_shield_evidence enable row level security;
revoke all on public.tt_presence_settings,public.tt_presence_shield_challenges,public.tt_presence_shield_evidence from public,anon,authenticated;
grant select,insert,update,delete on public.tt_presence_settings,public.tt_presence_shield_challenges,public.tt_presence_shield_evidence to service_role;
comment on table public.tt_presence_shield_evidence is 'Attendance evidence. Provisional punches preserve working-time claims but must never be presented as GPS+QR verified. Review decision is not proof of physical presence.';
