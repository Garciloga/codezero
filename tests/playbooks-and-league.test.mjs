import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
import {playbooksEnabled,playbookProgress,parsePlaybookContent} from "../lib/company-playbooks.ts";
import {weeklyLeagueEnabled,rankTeams,weekStartMexicoCity,LEAGUE_MIN_TEAM} from "../lib/weekly-league.ts";
const content={title:"Alta de cliente",summary:"Cómo dar de alta a un cliente nuevo.",audience:"Soporte",modules:[{title:"Revisión",lessons:[{title:"Revisar solicitud",body:"Comprueba número de cliente y prioridad.",minutes:5},{title:"Validar datos",body:"Confirma el correo con el responsable.",minutes:5}]}]};
test("both features are off by default",()=>{
 assert.equal(playbooksEnabled({}),false);assert.equal(playbooksEnabled({GARCILOGA_PLAYBOOKS:"1"}),true);
 assert.equal(weeklyLeagueEnabled({}),false);assert.equal(weeklyLeagueEnabled({GARCILOGA_WEEKLY_LEAGUE:"1"}),true);
});
test("playbook content reuses the course validator and drops unknown fields",()=>{
 assert.ok(parsePlaybookContent(content));
 assert.equal(parsePlaybookContent({...content,modules:[]}),null);
 assert.equal("secret" in (parsePlaybookContent({...content,secret:1})??{}),false);
});
test("a new playbook version needs to be read again",()=>{
 const reads=[{version:1,module:0,lesson:0},{version:1,module:0,lesson:1},{version:2,module:0,lesson:0}];
 assert.equal(playbookProgress(content,1,reads).percent,100);
 assert.equal(playbookProgress(content,2,reads).read,1);
});
test("league ranks teams by participation rate, hides small teams and shares ranks on ties",()=>{
 const row=(name,members,week,season)=>({team_id:name,team_name:name,members,week_participants:week,season_participants:season,season_completions:season});
 const ranked=rankTeams([row("B",10,5,8),row("A",5,4,4),row("C",4,4,4),row("D",10,5,8)]);
 assert.deepEqual(ranked.map(r=>[r.team_name,r.rank,r.weekRate]),[["A",1,80],["B",2,50],["D",2,50]]);
 assert.ok(ranked.every(r=>r.members>=LEAGUE_MIN_TEAM));
});
test("week starts on Monday 00:00 in Mexico City",()=>{
 assert.equal(weekStartMexicoCity(new Date("2026-10-23T17:00:00Z")),"2026-10-19T06:00:00.000Z");
 assert.equal(weekStartMexicoCity(new Date("2026-10-19T05:59:00Z")),"2026-10-12T06:00:00.000Z");
 assert.equal(weekStartMexicoCity(new Date("2026-10-19T06:00:00Z")),"2026-10-19T06:00:00.000Z");
});
test("league never exposes people and writes are server-only",()=>{
 const sql=fs.readFileSync("supabase/migrations/20261025140000_weekly_league.sql","utf8");
 assert.match(sql,/having count\(distinct r\.user_id\)>=5/);assert.match(sql,/member_kind<>'partner'/);assert.match(sql,/review_source in\('manager','admin'\)/);
 assert.ok(!/returns table\([^)]*user_id/.test(sql));
 const pb=fs.readFileSync("supabase/migrations/20261025130000_company_playbooks.sql","utf8");
 assert.match(pb,/state='published' and exists/);assert.ok(!/grant (insert|update|delete|all)[^;]*to authenticated/.test(pb));
});
