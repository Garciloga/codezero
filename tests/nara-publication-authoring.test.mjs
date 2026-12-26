import test from "node:test";
import assert from "node:assert/strict";
import { buildDraft, configuredTargets, NARA_MARKETING_WORKSPACE } from "../lib/nara/publication-authoring.ts";

const now=Date.parse("2026-11-05T12:00:00.000Z");
const target={provider:"buffer",channel:"linkedin",accountId:"channel_verified_1",accountIdentity:"linkedin:garciloga",label:"Garciloga LinkedIn"};
const targets=configuredTargets(JSON.stringify([target]));
const fields={provider:target.provider,channel:target.channel,accountId:target.accountId,
  text:"Hola Garciloga",locale:"es",dueAt:"2026-11-06T12:00:00.000Z",media:[]};

test("unconfigured and malformed destinations fail closed",()=>{
 assert.deepEqual(configuredTargets(undefined),[]);
 assert.deepEqual(configuredTargets("not json"),[]);
 assert.deepEqual(configuredTargets(JSON.stringify([{...target,accountId:"../unsafe"}])),[]);
 assert.equal(targets.length,1);
 assert.deepEqual(configuredTargets(JSON.stringify([target,target])),[]);
 assert.deepEqual(configuredTargets(JSON.stringify([target,{...target,accountId:"other_account"}])),[]);
 assert.deepEqual(configuredTargets(JSON.stringify([{...target,accountIdentity:"facebook:garciloga"}])),[]);

 assert.deepEqual(configuredTargets(JSON.stringify([{...target,accountIdentity:"INVALID SLUG"}])),[]);
 assert.throws(()=>buildDraft({...fields,accountId:"unlisted"},targets,now),/TARGET_NOT_CONFIGURED/);
});
test("server hashes canonical content by workspace, language, network and account",()=>{
 const a=buildDraft({...fields,text:"Cafe\u0301\r\nGarciloga"},targets,now);
 const b=buildDraft({...fields,text:"Café\nGarciloga"},targets,now);
 assert.equal(a.contentHash,b.contentHash);
 assert.equal(a.contentHash.length,64);
 assert.equal(a.workspaceId,NARA_MARKETING_WORKSPACE);
 assert.equal(a.accountIdentity,"linkedin:garciloga");
 assert.equal(a.payload.locale,"es");
 assert.notEqual(buildDraft({...fields,locale:"en"},targets,now).contentHash,
   buildDraft(fields,targets,now).contentHash);
 assert.notEqual(buildDraft({...fields,text:"Otro"},targets,now).contentHash,
   buildDraft(fields,targets,now).contentHash);
});
test("the same social account via different providers dedupes by content hash",()=>{
 const metricool={...target,provider:"metricool",accountId:"metricool_account_2"};
 const configured=configuredTargets(JSON.stringify([target,metricool]));
 const a=buildDraft(fields,configured,now);
 const b=buildDraft({...fields,provider:"metricool",accountId:"metricool_account_2"},configured,now);
 assert.equal(a.contentHash,b.contentHash);
 assert.equal(a.accountIdentity,b.accountIdentity);
 const differentIdentity=configuredTargets(JSON.stringify([{...target,accountIdentity:"linkedin:other"}]));
 assert.notEqual(a.contentHash,buildDraft(fields,differentIdentity,now).contentHash);
});
test("date, text, unsupported media and unknown language are rejected",()=>{
 assert.throws(()=>buildDraft({...fields,dueAt:"2020-01-01T00:00:00Z"},targets,now),/INVALID_DATE/);
 assert.throws(()=>buildDraft({...fields,dueAt:"not-date"},targets,now),/INVALID_DATE/);
 assert.throws(()=>buildDraft({...fields,text:""},targets,now),/INVALID_TEXT/);
 assert.throws(()=>buildDraft({...fields,text:"x".repeat(5001)},targets,now),/INVALID_TEXT/);
 assert.throws(()=>buildDraft({...fields,locale:"fr"},targets,now),/INVALID_LOCALE/);
 assert.throws(()=>buildDraft({...fields,media:["video"]},targets,now),/MEDIA_NOT_SUPPORTED_YET/);
});
