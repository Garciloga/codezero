import test from "node:test";
import assert from "node:assert/strict";
import {encodeQr,qrSvgPath} from "../lib/inventory/qr.mjs";
import {createAssetLabel} from "../lib/inventory/asset-label.mjs";
// Decoding was verified externally with OpenCV (QRCodeDetector) for 1-213 byte payloads, versions 1-10, all 8 masks.
const finderAt=(m,r,c)=>[0,1,2,3,4,5,6].every(i=>m[r][c+i]&&m[r+6][c+i]&&m[r+i][c]&&m[r+i][c+6])&&!m[r+1][c+1]&&m[r+3][c+3];
test("asset label fits a version 5 symbol with three finder patterns",()=>{
 const m=encodeQr(createAssetLabel("12345678-1234-1234-1234-123456789abc","87654321-4321-4321-4321-cba987654321"));
 assert.equal(m.length,37);const n=m.length;
 assert.ok(finderAt(m,0,0)&&finderAt(m,0,n-7)&&finderAt(m,n-7,0));
 assert.equal(m[n-8][8],true,"dark module");
});
test("timing patterns alternate and version grows with content",()=>{
 const m=encodeQr("x".repeat(150));assert.equal(m.length,17+4*8);
 for(let i=8;i<m.length-8;i++){assert.equal(m[6][i],i%2===0);assert.equal(m[i][6],i%2===0)}
 assert.equal(encodeQr("hola").length,21);
});
test("encoding is deterministic and rejects oversize content",()=>{
 assert.deepEqual(encodeQr("GRC"),encodeQr("GRC"));assert.throws(()=>encodeQr("x".repeat(300)),/demasiado largo/);
});
test("svg path includes quiet zone",()=>{const {size,d}=qrSvgPath(encodeQr("a"));assert.equal(size,29);assert.ok(d.startsWith("M4 4"));});
