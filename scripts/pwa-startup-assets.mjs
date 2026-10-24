import fs from "node:fs/promises";
import sharp from "sharp";

// Rasterize the approved app mark; no new logo or native client.
import {PWA_STARTUP_PROFILES as startupProfiles} from "../lib/pwa-startup.ts";
const icon=(await fs.readFile("app/icon.svg","utf8")).replace("#0E2A22","#073A2D");
await fs.mkdir("public/pwa",{recursive:true});
for(const {width,height,scale} of startupProfiles){
 const w=width*scale,h=height*scale,size=96*scale;
 const mark=await sharp(Buffer.from(icon)).resize(size,size).png().toBuffer();
 const underline=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+48*scale+'" height="'+4*scale+'"><rect width="100%" height="100%" rx="'+2*scale+'" fill="#FF8A5B"/></svg>');
 await sharp({create:{width:w,height:h,channels:4,background:"#073A2D"}}).composite([
  {input:mark,left:Math.round((w-size)/2),top:Math.round((h-size)/2)-24*scale},
  {input:underline,left:Math.round((w-48*scale)/2),top:Math.round((h+size)/2)},
 ]).png({palette:true,compressionLevel:9}).toFile("public/pwa/startup-"+width+"x"+height+".png");
}
console.log("Generated "+startupProfiles.length+" PWA startup images from the approved mark.");
