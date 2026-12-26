import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
import {NOTICE_TYPES} from "../lib/notification-types.ts";
import {JOB_PROVIDERS} from "../lib/ops.ts";
const sql=fs.readFileSync("supabase/migrations/20261025100000_workshop_reminders.sql","utf8");
test("workshop reminders are an ops job and a user-controllable notice category",()=>{
 assert.ok(Object.hasOwn(JOB_PROVIDERS,"workshops.reminders"));
 assert.ok(Object.hasOwn(NOTICE_TYPES,"workshop"));
 for(const type of Object.keys(NOTICE_TYPES))assert.match(sql.split("notice_preferences_disabled_types_check")[2],new RegExp("'"+type+"'"),type+" can be disabled");
});
test("reminders are idempotent, skip cancelled registrations and never include the session link",()=>{
 assert.match(sql,/p.cancelled_at is null/);
 assert.match(sql,/':24h'/);
 assert.match(sql,/email_confirmed_at is not null/);
 assert.ok(!sql.includes("meeting_url"));
 assert.match(sql,/to service_role/);
 assert.match(sql,/from public,anon,authenticated/);
});
test("reminder job is skipped while workshops are disabled",()=>{
 const server=fs.readFileSync("lib/ops-server.ts","utf8");
 assert.match(server,/'workshops.reminders':async admin=>\{if\(!workshopsEnabled\(\)\)/);
});
