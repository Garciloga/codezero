-- Dedicated private storage for generated attendance archives. There are no client download policies.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values (
  'attendance-report-archives','attendance-report-archives',false,8388608,
  array['application/json','text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/pdf']
);

-- Keep broader application storage policies from conferring direct client access.
create policy attendance_report_archives_server_only on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'attendance-report-archives')
  with check (bucket_id <> 'attendance-report-archives');
