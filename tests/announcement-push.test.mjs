import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261107110000_announcement_mobile_push.sql');

test('comunicados requieren consentimiento por categoría y no llevan contenido privado en el push',()=>{
 assert.match(sql,/'operations'=any\(d\.push_categories\)/);
 assert.match(sql,/codezero_private\.announcement_audience_match\(a,p\.id\)/);
 assert.match(sql,/a\.status='published' and a\.starts_at<=now\(\)/);
 assert.match(sql,/a\.expires_at is null or a\.expires_at>now\(\)/);
 assert.match(sql,/on conflict\(user_id,dedupe_key\) do nothing/);
 assert.match(sql,/current_user <> 'service_role'/);
 assert.match(sql,/revoke all on function public\.announcement_push_due\(integer\) from public,anon,authenticated/);
 assert.doesNotMatch(sql,/alter table public\.profiles/);
 assert.doesNotMatch(sql,/insert into public\.mobile_push_outbox/i); // el trigger existente conserva el opt-in
 assert.match(read('lib/mobile-push.ts'),/const GENERIC/);
 assert.match(read('app/mobile/mobile-push-settings.tsx'),/\["operations","Comunicados de plataforma/);
});
test('push se inicia por el worker tras migración y con feature flag separado',()=>{
 const ops=read('lib/ops-server.ts');
 assert.match(ops,/GARCILOGA_ANNOUNCEMENT_PUSH==='1'/);
 assert.match(ops,/mobilePushEnabled\(\)/);
 assert.match(ops,/rpc\('announcement_push_due'/);
 assert.match(ops,/dispatchMobilePush\(admin\)/);
});
test('al cancelar, editar, expirar, dejar de pertenecer al público u optar por no recibir, el claim omite la notificación',()=>{
 assert.match(sql,/announcement_push_eligible\(n\.dedupe_key,n\.user_id\)/);
 assert.match(sql,/p_key='announcement-push:'\|\|a\.id::text\|\|':v'\|\|a\.version::text/);
 assert.match(sql,/coalesce\(o\.category=any\(d\.push_categories\),false\)/);
 assert.match(sql,/state='skipped'/);
});
test('la campana no duplica el aviso que ya llega por announcements_for_me',()=>{
 const notices=read('lib/notifications-server.ts');
 assert.match(notices,/dedupe_key/);
 assert.match(notices,/!n\.dedupe_key\?\.startsWith\('announcement-push:'\)/);
 assert.match(notices,/rpc\('announcements_for_me'\)/);
});
