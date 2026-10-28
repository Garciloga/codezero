import test from 'node:test';
import assert from 'node:assert/strict';
import {leadershipProgress,progressRollup} from '../lib/leadership-progress.ts';
const person=(id,reports_to,percent=50,role='learner')=>({user_id:id,display_name:id,reports_to,percent,role,total:2,completed:percent===100?2:1});

test('un líder sigue subordinado a otro y a la vez supervisa su propio equipo',()=>{
 const p=[person('senior',null,100,'manager'),person('lead','senior',50,'manager'),person('junior','lead',100),person('outsider',null,0)];
 const a=leadershipProgress({viewerId:'senior',viewerRole:'manager',people:p,teams:[],memberships:[]});
 assert.deepEqual(a.directReports.map(x=>x.user_id),['lead']);
 assert.deepEqual(a.indirectReports.map(x=>x.user_id),['junior']);
 const b=leadershipProgress({viewerId:'lead',viewerRole:'manager',people:p,teams:[],memberships:[]});
 assert.deepEqual(b.directReports.map(x=>x.user_id),['junior']);
 assert.deepEqual(b.people.map(x=>x.user_id),['junior']);
});
test('compartir equipo de líderes no da permiso de supervisión',()=>{
 const p=[person('lead',null),person('peer',null),person('report','lead')];
 const team=[{id:'t',name:'Líderes'}];const memberships=p.map(x=>({team_id:'t',user_id:x.user_id}));
 const r=leadershipProgress({viewerId:'lead',viewerRole:'manager',people:p,teams:team,memberships});
 assert.deepEqual(r.people.map(x=>x.user_id),['report']);
 assert.deepEqual(r.groups.map(x=>x.people),[1]);
});
test('delegación explícita y alcance de administrador, con promedios de datos válidos',()=>{
 const people=[person('lead',null),person('peer',null,null),person('report',null,100)];
 const base={viewerId:'lead',people,teams:[{id:'t',name:'Soporte'}],memberships:[{team_id:'t',user_id:'report'}]};
 const restricted=leadershipProgress({...base,viewerRole:'manager'});
 assert.equal(restricted.people.length,0);
 const delegated=leadershipProgress({...base,viewerRole:'manager',delegatedTeamIds:['t']});
 assert.deepEqual(delegated.people.map(x=>x.user_id),['report']);
 assert.deepEqual(delegated.groups.map(x=>x.average),[100]);
 const admin=leadershipProgress({...base,viewerRole:'admin'});
 assert.deepEqual(admin.people.map(x=>x.user_id),['peer','report']);
 assert.equal(progressRollup([person('x',null,null),person('y',null,100)]).average,100);
});
test('ciclos y personas no autorizadas no amplían el árbol',()=>{
 const p=[person('a','b'),person('b','a'),person('unseen','nobody'),person('leader',null)];
 const r=leadershipProgress({viewerId:'leader',viewerRole:'manager',people:p,teams:[],memberships:[]});
 assert.equal(r.people.length,0);
});
