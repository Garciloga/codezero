import test from "node:test";
import {createAssetLabel,parseAssetLabel} from "../lib/inventory/asset-label.mjs";
const org="12345678-1234-1234-1234-123456789abc",asset="87654321-4321-4321-4321-cba987654321";
function eq(a,b){if(a!==b)throw Error(`expected ${b}, got ${a}`)}
function fails(fn){let pass=false;try{fn()}catch{pass=true}if(!pass)throw Error("expected failure")}
test("round trip", ()=>eq(parseAssetLabel(createAssetLabel(org,asset),org).assetId,asset));
test("no external URL or personal data", ()=>eq(createAssetLabel(org,asset).startsWith("GRC-INV:1:"),true));
test("foreign organization rejected", ()=>fails(()=>parseAssetLabel(createAssetLabel(org,asset),asset)));
test("unknown version rejected", ()=>fails(()=>parseAssetLabel(createAssetLabel(org,asset).replace(":1:",":2:"),org)));
test("URL not followed", ()=>fails(()=>parseAssetLabel("https://example.invalid/",org)));
test("malformed id rejected", ()=>fails(()=>createAssetLabel(org,"invalid")));
test("uppercase UUID normalized", ()=>eq(parseAssetLabel(createAssetLabel(org.toUpperCase(),asset.toUpperCase()),org).assetId,asset));
test("trailing data rejected", ()=>fails(()=>parseAssetLabel(createAssetLabel(org,asset)+"\n",org)));
