import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('series batches have database-enforced dedupe and bound 100',()=>{
 const sql=read('supabase/migrations/20261110214000_harkat_communications_series_batches.sql');
 assert.match(sql,/batch_series_id uuid not null default gen_random_uuid\(\)/);
 assert.match(sql,/batch_number integer not null default 1/);
 assert.match(sql,/unique index if not exists harkat_campaign_series_batch_unique/);
 assert.match(sql,/pg_advisory_xact_lock\(hashtextextended\(v_campaign\.batch_series_id::text,0\)\)/);
 assert.match(sql,/prior\.batch_series_id=v_campaign\.batch_series_id/);
 assert.match(sql,/prior\.status in \('prepared','queued','paused','completed'\)/);
 assert.match(sql,/lower\(btrim\(earlier\.email\)\)=r\.email/);
 assert.match(sql,/v_input_count>100/);
 assert.match(sql,/service_role/);
 assert.doesNotMatch(sql,/HARKAT_BULK_SEND_ENABLED\s*=\s*['"]1/);
});

test('preview and prepare must both skip prior recipients and fail closed',()=>{
 const audience=read('lib/harkat/communications-audience-server.ts');
 const prepare=read('app/api/admin/crm/comunicaciones/preparar/route.ts');
 const editor=read('app/admin/crm/comunicaciones/[id]/page.tsx');
 assert.match(audience,/loadPriorHarkatBatchEmails/);
 assert.match(audience,/getRemainingHarkatBatchPreview/);
 assert.match(audience,/\.in\('status',\['prepared','queued','paused','completed'\]\)/);
 assert.match(audience,/prior\.has\(x\.email\.trim\(\)\.toLowerCase\(\)\)/);
 assert.match(prepare,/getRemainingHarkatBatchPreview/);
 assert.match(prepare,/slice\(0,requestedLimit\)/);
 assert.match(editor,/Crear siguiente segmento de destinatarios/);
 assert.match(editor,/sin repetir destinatarios/);
});

test('next batch is an owner-only draft with copied private attachments, not a delivery',()=>{
 const route=read('app/api/admin/crm/comunicaciones/siguiente-lote/route.ts');
 assert.match(route,/isTrustedBrowserRequest/);
 assert.match(route,/staff\.profile\.role!=='owner'/);
 assert.match(route,/source\.status/);
 assert.match(route,/\['queued','completed'\]/);
 assert.match(route,/getRemainingHarkatBatchPreview/);
 assert.match(route,/source\.batch_series_id,''/);
 assert.match(route,/storage\.copy\(f\.storage_path,path\)/);
 assert.match(route,/content_id:f\.is_inline\?ids\.get\(f\.content_id!\):null/);
 assert.match(route,/status:'draft'/);
 assert.doesNotMatch(route,/harkat_queue_communication|resend\.emails\.send|storage\.getPublicUrl/);
});
