-- Register the missing schedule without enabling any background dispatch.
insert into public.ops_schedules(kind,every_minutes,offset_minutes,priority,enabled)
 values('eco.daily',60,10,160,false) on conflict(kind) do nothing;
