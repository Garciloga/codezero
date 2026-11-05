import test from "node:test";
import assert from "node:assert/strict";
import {planPartialLeave} from "../lib/leave/intervals.ts";

const base={shift:{id:"s1",startUtc:"2026-12-10T09:00:00Z",endUtc:"2026-12-10T17:00:00Z",expectedBreakMinutes:0},
 date:"2026-12-10",timezone:"UTC",unit:"DAYS"};

test("half-day AM and PM cover exactly half of the scheduled shift",()=>{
 const morning=planPartialLeave({...base,portion:"HALF_DAY_AM",requestedHours:null,startOffsetMinutes:null});
 const evening=planPartialLeave({...base,portion:"HALF_DAY_PM",requestedHours:null,startOffsetMinutes:null});
 assert.equal(morning.netUnits,0.5);
 assert.equal(evening.netUnits,0.5);
 assert.equal(morning.startUtc,"2026-12-10T09:00:00.000Z");
 assert.equal(morning.endUtc,"2026-12-10T13:00:00.000Z");
 assert.equal(evening.startUtc,"2026-12-10T13:00:00.000Z");
 assert.equal(evening.endUtc,"2026-12-10T17:00:00.000Z");
});
test("hourly PTO deducts precise scheduled shift fraction for boundary leave",()=>{
 const first=planPartialLeave({...base,portion:"HOURLY",requestedHours:2,startOffsetMinutes:0});
 const last=planPartialLeave({...base,portion:"HOURLY",requestedHours:2,startOffsetMinutes:360});
 assert.equal(first.netUnits,0.25);
 assert.equal(last.netUnits,0.25);
 assert.equal(first.minutes,120);
 assert.equal(last.startUtc,"2026-12-10T15:00:00.000Z");
 const tracked=planPartialLeave({...base,unit:"HOURS",portion:"HOURLY",requestedHours:2,startOffsetMinutes:360});
 assert.equal(tracked.netUnits,2);
});
test("interior hourly leave is supported and full-length hourly requests remain disallowed",()=>{
 const inside=planPartialLeave({...base,portion:"HOURLY",requestedHours:2,startOffsetMinutes:60});
 assert.equal(inside.startUtc,"2026-12-10T10:00:00.000Z");
 assert.equal(inside.endUtc,"2026-12-10T12:00:00.000Z");
 assert.equal(inside.netUnits,0.25);
 assert.throws(()=>planPartialLeave({...base,portion:"HOURLY",requestedHours:8,startOffsetMinutes:0}),/FULL_SHIFT/);
});
test("unspecified break location is never guessed",()=>{
 assert.throws(()=>planPartialLeave({...base,shift:{...base.shift,expectedBreakMinutes:30},portion:"HALF_DAY_AM",requestedHours:null,startOffsetMinutes:null}),/BREAK_POSITION/);
});
test("DST and overnight shifts are calculated in real elapsed minutes",()=>{
 const x=planPartialLeave({shift:{id:"dst",startUtc:"2026-11-01T07:00:00Z",endUtc:"2026-11-01T16:00:00Z",expectedBreakMinutes:0},
  date:"2026-11-01",timezone:"America/Los_Angeles",unit:"HOURS",
  portion:"HALF_DAY_AM",requestedHours:null,startOffsetMinutes:null});
 assert.equal(x.minutes,270);
 assert.equal(x.netUnits,4.5);
 assert.equal(x.endUtc,"2026-11-01T11:30:00.000Z");
});
