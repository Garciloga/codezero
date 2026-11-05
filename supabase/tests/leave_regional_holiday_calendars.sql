begin;
do $qa$
declare tenant uuid;owner_id uuid;outsider uuid;result jsonb;next_result jsonb;readback jsonb;cid uuid;
begin
 select id into owner_id from auth.users order by id limit 1;
 select id into outsider from auth.users order by id offset 1 limit 1;
 if outsider is null then raise exception 'QA_HOLIDAY_REQUIRES_2_USERS';end if;
 insert into public.organizations(name) values('QA Regional Holiday Revision') returning id into tenant;
 insert into public.organization_memberships(organization_id,user_id,role,display_name,active)
 values(tenant,owner_id,'owner','Calendar Owner',true),(tenant,outsider,'learner','Calendar Worker',true);
 result:=public.leave_publish_holiday_calendar(
 tenant,owner_id,'MX','MX-CMX','CDMX 2027',
 '[{"date":"2027-01-01","name":"Año nuevo"},{"date":"2027-02-01","name":"Descanso de prueba"}]'::jsonb,
 'Initial regional calendar import');
 cid:=(result->>'calendarId')::uuid;
 if result->>'revision'<>'1' then raise exception 'QA_CALENDAR_VERSION_ONE:%',result;end if;
 next_result:=public.leave_publish_holiday_calendar(tenant,owner_id,'MX','MX-CMX','CDMX 2027',
 '[{"date":"2027-01-01","name":"Año nuevo"},{"date":"2027-02-01","name":"Cambio regional"}]'::jsonb,
 'Local public holiday name corrected');
 if next_result->>'revision'<>'2' or next_result->>'calendarId'<>result->>'calendarId'
 then raise exception 'QA_VERSION_BUMP_FAILED:%',next_result;end if;
 if (select count(*) from public.leave_holiday_calendar_revisions
 where tenant_id=tenant and calendar_id=cid)<>2
 then raise exception 'QA_AUDIT_VERSION_HISTORY_MISSING';end if;
 if (select holidays->1->>'name' from public.holiday_calendars where id=cid)<>'Cambio regional'
 then raise exception 'QA_LIVE_HOLIDAY_NOT_UPDATED';end if;
 readback:=public.leave_list_holiday_calendars(tenant,outsider);
 if jsonb_array_length(readback)<>1 or readback->0->>'latestRevision'<>'2'
 then raise exception 'QA_MEMBER_CANNOT_READ_CALENDAR:%',readback;end if;
 begin
 perform public.leave_publish_holiday_calendar(tenant,outsider,'MX','MX-VER','Veracruz 2027',
 '[]'::jsonb,'Nonadministrator should not publish');
 raise exception 'QA_MEMBER_PUBLISHED_CALENDAR';
 exception when insufficient_privilege then null;end;
 begin
 perform public.leave_list_holiday_calendars(gen_random_uuid(),outsider);
 raise exception 'QA_CROSS_TENANT_CALENDAR';
 exception when insufficient_privilege then null;end;
 begin
 perform public.leave_publish_holiday_calendar(tenant,owner_id,'MX','MX-CMX','CDMX 2027',
 '[{"date":"2027-02-30","name":"Bad invalid date"}]'::jsonb,'Date should not be accepted');
 raise exception 'QA_MALFORMED_DATE_PUBLISHED';
 exception when check_violation then
 if sqlerrm not like '%LEAVE_HOLIDAY_INVALID_DATE%' then raise;end if;
 end;
 begin
 perform public.leave_publish_holiday_calendar(tenant,owner_id,'MX','MX-CMX','CDMX 2027',
 '[{"date":"2027-01-01","name":"First event"},{"date":"2027-01-01","name":"Second event"}]'::jsonb,
 'Duplicate date should be rejected');
 raise exception 'QA_DUPLICATE_HOLIDAY_PUBLISHED';
 exception when check_violation then
 if sqlerrm not like '%LEAVE_HOLIDAY_DUPLICATE_DATES%' then raise;end if;
 end;
 begin
 update public.leave_holiday_calendar_revisions set reason='tampered' where tenant_id=tenant;
 raise exception 'QA_CALENDAR_AUDIT_MUTABLE';
 exception when sqlstate '55000' then null;end;
 if (select count(*) from public.leave_requests where tenant_id=tenant)<>0
 then raise exception 'QA_HOLIDAY_CHANGED_REQUEST_HISTORY';end if;
 set constraints all immediate;
end $qa$;
rollback;