import {test} from "node:test";
import assert from "node:assert/strict";
import {internalNoticeHref,safeMobileNotice} from "../lib/mobile-notice-links.ts";

test("Mobile notification URL guard accepts only internal paths",()=>{
 for(const path of ["/notifications","/role-training?organization_id=123","/teams/x/messages"]){
   assert.equal(internalNoticeHref(path),path);
 }
 for(const path of ["","javascript:alert(1)","https://evil.example","//evil.example/x","/\\evil.example/x",
  "/%2Fevil.example","/%5Cevil.example","/\u0000x","/".repeat(513),undefined,null]){
   assert.equal(internalNoticeHref(path),null,String(path));
 }
 assert.equal(internalNoticeHref("/notifications#external"),"/notifications");
});

test("Mobile notice parser rejects malformed payloads and ignores private fields",()=>{
 const safe=safeMobileNotice({id:"notice:1",title:"Nuevo mensaje",href:"/notifications",at:"2026-10-23T10:00:00Z",read:false,secret:"NEVER_SHOW"});
 assert.deepEqual(safe,{id:"notice:1",title:"Nuevo mensaje",href:"/notifications",at:"2026-10-23T10:00:00Z",read:false});
 for(const invalid of [null,{},{title:"x",href:"/x"},{id:"x",title:"",href:"/x",at:"today",read:false},
  {id:"x",title:"x",href:"https://evil.com",at:"today",read:false},
  {id:"x",title:"x",href:"/x",at:"today",read:"no"}]){
   assert.equal(safeMobileNotice(invalid),null);
 }
});
