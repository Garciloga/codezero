import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const renderer=readFileSync(new URL("../lib/marketing/nara-organic-assets.tsx",import.meta.url),"utf8");
const imageRoute=readFileSync(new URL("../app/api/marketing/media/nara/route.tsx",import.meta.url),"utf8");
const video=readFileSync(new URL("../app/components/nara-video-export.tsx",import.meta.url),"utf8");
const editorial=readFileSync(new URL("../app/api/admin/nara-editorial/route.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../app/components/nara-editorial-ideas.tsx",import.meta.url),"utf8");

test("campaign images support all themes, Spanish and English, and four social formats",()=>{
 for(const topic of ["decisions","teams","growth","talent"]){
   assert.match(renderer,new RegExp(topic+"\\s*:\\s*\\{"));
 }
 for(const key of ["es:","en:","linkedin","facebook","instagram","tiktok"]){
   assert.ok(renderer.includes(key),key);
 }
 assert.match(renderer,/1080,height:1920/);
 assert.match(renderer,/1080,height:1350/);
 assert.match(renderer,/1200,height:675/);
 assert.match(renderer,/garciloga\.com/);
 assert.match(renderer,/ImageResponse/);
});
test("images retain real Garciloga vector logo, colors, and avoid fabricated user outcomes",()=>{
 assert.match(renderer,/viewBox="0 0 463 475"/);
 assert.match(renderer,/#005a46/);
 assert.match(renderer,/#81f3bd/);
 assert.match(renderer,/No promete resultados profesionales específicos/);
 assert.match(renderer,/No guaranteed professional outcomes/);
 assert.doesNotMatch(renderer,/100% efectividad|usuarios satisfechos|ROI garantizado/);
});
test("public image route only accepts allowlisted themes, language, channel and variant",()=>{
 assert.match(imageRoute,/topics\.has\(/);
 assert.match(imageRoute,/locales\.has\(/);
 assert.match(imageRoute,/channels\.has\(/);
 assert.match(imageRoute,/variants\.has\(/);
 assert.match(imageRoute,/INVALID_CREATIVE/);
 assert.match(imageRoute,/renderNaraVisualAsset/);
 assert.doesNotMatch(imageRoute,/request\.nextUrl\.searchParams\.get\("text"\)/);
});
test("editorial API supplies brand assets but never confuses media with social publication",()=>{
 assert.match(editorial,/naraVisualAssetUrl/);
 assert.match(editorial,/staticImage:/);
 assert.match(editorial,/verticalVideoScenes:/);
 assert.match(editorial,/imageReady:true/);
 assert.match(editorial,/videoReady:false/);
 assert.match(editorial,/published:false/);
 assert.match(ui,/NaraVideoExport/);
 assert.match(ui,/Imagen principal/);
 assert.match(ui,/Variante caminos/);
});
test("local video export uses real MediaRecorder output rather than an image called video",()=>{
 assert.match(video,/MediaRecorder\.isTypeSupported/);
 assert.match(video,/captureStream\(24\)/);
 assert.match(video,/new MediaRecorder\(/);
 assert.match(video,/recorder\.start\(250\)/);
 assert.match(video,/URL\.createObjectURL\(blob\)/);
 assert.match(video,/video\/webm/);
 assert.match(video,/video\/mp4/);
 assert.match(video,/getTracks\(\)\.forEach\(track=>track\.stop\(\)\)/);
 assert.match(video,/INVALID_MEDIA_SOURCE/);
 assert.match(video,/sin narración ni música|sin música|sin narración/);
 assert.doesNotMatch(video,/fetch\(["']https?:\/\/|sendToMetricool|publishPostNow/);
});
