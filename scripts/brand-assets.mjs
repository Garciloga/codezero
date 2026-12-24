import {readFile,writeFile} from "node:fs/promises";
import {launcherVector,markSvg,openingSvg,splashVector,tabIconSvg,wordmarkGroup} from "../lib/brand/original-g.mjs";
// Writes every vector copy of the original G. Afterwards run scripts/pwa-startup-assets.mjs for the PNGs.
const at=path=>new URL("../"+path,import.meta.url),drawable="mobile/android/app/src/main/res/drawable/";
const wordmark=await readFile(at(drawable+"brand_wordmark.xml"),"utf8");
const next=wordmark.replace(/<group android:name="g"[\s\S]*?<\/group>/,wordmarkGroup());
if(!next.includes(wordmarkGroup()))throw Error("brand_wordmark.xml: falta el grupo de la G");
await Promise.all([
 writeFile(at("docs/brand/garciloga-g-original.svg"),openingSvg()),
 writeFile(at("public/brand-g.svg"),markSvg()),
 writeFile(at("app/icon.svg"),tabIconSvg()),
 writeFile(at(drawable+"splash_icon.xml"),splashVector()),
 writeFile(at(drawable+"ic_launcher_foreground.xml"),launcherVector()),
 writeFile(at(drawable+"brand_wordmark.xml"),next),
]);
console.log("Generated 6 vector files from lib/brand/original-g.mjs.");
