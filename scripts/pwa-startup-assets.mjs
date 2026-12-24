import fs from "node:fs/promises";
import sharp from "sharp";

// App icons: the approved G (public/brand-g.svg) on brand paper; the flat forest disappears on dark green.
// iPhone launch images: the owner's original lit G on its own dark ground, as in the Android splash.
import {OPENING_GROUND,openingSvg} from "./brand-opening-mark.mjs";
import {PWA_STARTUP_PROFILES as startupProfiles} from "../lib/pwa-startup.ts";
const PAPER="#FFFEFB";
const brand=await fs.readFile("public/brand-g.svg");
const opening=Buffer.from(openingSvg());
const draw=async(file,w,h,size,source=brand,background=PAPER)=>{
 const mark=await sharp(source,{density:300}).resize(size,size,{fit:"contain",background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();
 await sharp({create:{width:w,height:h,channels:3,background}}).composite([
  {input:mark,left:Math.round((w-size)/2),top:Math.round((h-size)/2)},
 ]).png({compressionLevel:9}).toFile(file);
};
await fs.mkdir("public/pwa",{recursive:true});
await Promise.all([
 ...startupProfiles.map(({width,height,scale})=>draw("public/pwa/startup-"+width+"x"+height+".png",width*scale,height*scale,176*scale,opening,OPENING_GROUND)),
 draw("public/icon-192.png",192,192,142),
 draw("public/icon-512.png",512,512,379),
 // Maskable: the mark stays inside the 80 % safe circle.
 draw("public/icon-maskable-512.png",512,512,297),
 draw("app/apple-icon.png",180,180,126),
]);
console.log("Generated "+startupProfiles.length+" launch images and 4 app icons from the approved mark.");
