import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root));
const source=path=>read(path).toString('utf8');

function pngSize(bytes){
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a','Invalid PNG signature');
 assert.equal(bytes.toString('ascii',12,16),'IHDR','Missing PNG IHDR');
 const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
 assert.ok(width>0&&height>0&&width<=8192&&height<=8192,'Invalid raster dimensions');
 return {width,height};
}

test('PWA app icons have adequate native density and remain small',()=>{
 for(const [file,size] of [['icon-192.png',192],['icon-512.png',512],['icon-maskable-512.png',512]]){
  const data=read('public/'+file),dimensions=pngSize(data);
  assert.ok(dimensions.width>=size&&dimensions.height>=size,file+' density too low');
  assert.ok(data.byteLength<200_000,file+' oversized');
 }
 const manifest=source('app/manifest.ts');
 assert.match(manifest,/\/brand-g\.svg/);
 assert.match(manifest,/\/icon-512\.png/);
 assert.match(manifest,/\/icon-maskable-512\.png/);
 assert.match(manifest,/purpose:\s*'maskable'/);
});

test('Brand and dashboard art are actual infinitely scalable vector sources',()=>{
 for(const file of ['brand-g.svg','executive-horizon.svg','garciloga-mobile-professional.svg']){
  const svg=source('public/'+file);
  assert.match(svg,/<svg\s/);
  assert.match(svg,/viewBox="/);
  assert.doesNotMatch(svg,/<image\b[^>]+(?:href|xlink:href)=/);
  assert.ok(Buffer.byteLength(svg,'utf8')<50_000,file+' vector asset is excessive');
 }
});

test('Startup splash images decode as genuine PNG files with usable dimensions',()=>{
 for(const file of ['startup-360x800.png','startup-390x844.png','startup-430x932.png','startup-768x1024.png','startup-1024x768.png']){
  const size=pngSize(read('public/pwa/'+file));
  assert.ok(size.width>=320&&size.height>=600,file+' invalid splash density');
 }
});

test('Android shares web visuals while retaining secure native rendering',()=>{
 const manifest=source('mobile/android/app/src/main/AndroidManifest.xml');
 const activity=source('mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt');
 assert.match(manifest,/android:hardwareAccelerated="true"/);
 assert.match(activity,/cacheMode = WebSettings\.LOAD_NO_CACHE/);
 assert.match(activity,/mixedContentMode = WebSettings\.MIXED_CONTENT_NEVER_ALLOW/);
 assert.match(activity,/webViewSupportsSafeArea/);
 assert.match(activity,/setSoftInputMode/);
});
