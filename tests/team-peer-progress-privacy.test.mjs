import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sql=source('supabase/migrations/20261028190000_team_peer_progress_visibility.sql');
const cards=source('app/api/teams/peer-progress/route.ts');
const photo=source('app/api/teams/peer-progress/photo/route.ts');
const toggle=source('app/api/teams/peer-progress/visibility/route.ts');
const section=source('app/components/experience/peer-progress-section.tsx');
const control=source('app/components/experience/team-peer-visibility-control.tsx');
const page=source('app/inicio/page.tsx');
const leader=source('lib/leader-dashboard-server.ts');
test('privacidad por defecto: una fila desactivada y sin cambios de visibilidad para otros equipos',()=>{
 assert.match(sql,/peer_progress_visible boolean not null default false/);
 assert.match(sql,/where organization_id=p_org and id=p_team and peer_progress_visible is distinct from p_enabled/);
 assert.match(sql,/t\.peer_progress_visible/);
 assert.match(sql,/tm\.user_id=actor/);
 assert.match(sql,/tm\.user_id<>actor/);
 assert.match(sql,/and child\.reports_to=actor/);
});
test('cambio de visibilidad: privilegios de administrador o líder acotado por equipo',()=>{
 assert.match(sql,/actor_role in \('owner','admin'\)/);
 assert.match(sql,/actor_role in \('manager','supervisor'\)/);
 assert.match(sql,/g\.can_view/);
 assert.match(sql,/p\.status='active'/);
 assert.match(sql,/p\.deleted_at is null/);
 assert.match(sql,/team_peer_progress_visibility/);
 assert.match(toggle,/isTrustedBrowserRequest\(req\)/);
 assert.match(toggle,/typeof input\.enabled!=='boolean'/);
 assert.match(toggle,/set_team_peer_progress_visibility/);
 assert.match(toggle,/consumeRateLimit/);
});
test('contrato del RPC: solamente usuario, porcentaje y foto',()=>{
 assert.match(sql,/returns table\(user_id uuid, progress_percent integer, has_photo boolean\)/);
 assert.match(sql,/count\(distinct a\.activity_key\)/);
 assert.match(sql,/e\.completed=true/);
 assert.match(cards,/progress_percent:/);
 assert.match(cards,/has_photo:/);
 assert.doesNotMatch(cards,/\.select\(.+\*|\.from\('learning_|\.from\('detroid_/);
 assert.doesNotMatch(cards,/(choices|tree|scenario|evidence_history|decision_nodes|answers)/);
});
test('fotos: requiere autorización actualizada en la consulta y sin caché público',()=>{
 assert.match(photo,/rpc\('team_peer_progress'/);
 assert.match(photo,/p\.user_id===peer&&p\.has_photo===true&&p\.user_id!==user\.id/);
 assert.match(photo,/Cache-Control':'private, no-store/);
 assert.match(photo,/PHOTO_BUCKET/);
 assert.doesNotMatch(photo,/signedUrl|publicUrl/);
});
test('las tarjetas de compañeros no tienen enlaces al análisis, ni nombre ni decisiones',()=>{
 assert.match(section,/user_id',user\.id/);
 assert.match(section,/\.eq\('peer_progress_visible',true\)/);
 assert.match(section,/card\.progress_percent/);
 assert.match(section,/card\.has_photo/);
 assert.doesNotMatch(section,/href=|<Link|DetroidJourney|decision|tree|scenario|attempt|\.display_name/);
 assert.match(control,/aria-pressed=\{team\.enabled\}/);
 assert.match(page,/PeerProgressSection organizationId=\{data\.organizationId\}/);
 assert.match(page,/TeamPeerVisibilityControl organizationId=\{orgId\}/);
 assert.match(leader,/leadershipProgress/);
});
