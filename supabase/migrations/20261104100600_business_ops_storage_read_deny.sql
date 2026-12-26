-- Garciloga PR #420: block direct client reads of Business Operations Storage.
-- Legacy broad SELECT policies allow unrelated buckets (bucket_id <> own bucket);
-- a restrictive policy is an AND across permissive policies.
-- All authorized access must pass through server-side resource RLS and short signed links.
create policy business_ops_storage_block_direct_client_select
 on storage.objects as restrictive for select to authenticated
 using(bucket_id <> 'business-ops');
