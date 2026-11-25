begin;
-- This restriction applies ONLY to Inventory evidence, not other buckets.
-- All client-side operations remain routed through the authorized server.
create policy inventory_evidence_server_only on storage.objects
as restrictive for all to anon,authenticated
using (bucket_id <> 'inventory-asset-evidence')
with check (bucket_id <> 'inventory-asset-evidence');
commit;
