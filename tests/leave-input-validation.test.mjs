import test from "node:test";
import assert from "node:assert/strict";
import {isValidLeaveDate,parseLeavePortion} from "../lib/leave/input-validation.ts";

test("leave dates must be actual ISO calendar days", () => {
  for (const date of ["2026-11-05","2024-02-29","2026-12-31"]) {
    assert.equal(isValidLeaveDate(date),true,date);
  }
  for (const date of ["2026-02-29","2026-02-30","2026-04-31","2026-13-01","2026-00-01","2026-01-00","2026-1-01","not-a-date",null,12]) {
    assert.equal(isValidLeaveDate(date),false,String(date));
  }
});

test("leave portion defaults only when omitted and rejects unsupported values", () => {
  assert.equal(parseLeavePortion(undefined),"FULL_DAY");
  assert.equal(parseLeavePortion(null),"FULL_DAY");
  for(const portion of ["FULL_DAY","HALF_DAY_AM","HALF_DAY_PM","HOURLY"]) {
    assert.equal(parseLeavePortion(portion),portion);
  }
  for(const value of ["","HALF_DAY","HOURLY_EXTRA",0,false,{},[]]) {
    assert.throws(()=>parseLeavePortion(value),/LEAVE_PORTION_INVALID/);
  }
});
