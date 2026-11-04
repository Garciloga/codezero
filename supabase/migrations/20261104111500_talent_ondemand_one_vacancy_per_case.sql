-- One vacancy / one placement / one success-fee obligation; two independent cases allowed per account.
begin;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='talent_od_single_placement_per_case') then
  alter table public.talent_od_requests
   add constraint talent_od_single_placement_per_case check(openings=1) not valid;
 end if;
end $$;
commit;
