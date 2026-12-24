import {writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";

// The owner's original G (company cover art, 1600x640) redrawn with real curves and its own light.
// One source for the web SVG and the Android splash: edit the layers here, then run this script.
export const OPENING_GROUND="#022B2A";
const linear=(x1,y1,x2,y2,...stops)=>({type:"linear",x1,y1,x2,y2,stops});
const radial=(cx,cy,r,...stops)=>({type:"radial",cx,cy,r,stops});
const RING="M735,222 C661,136 550,84 422,84 C210,84 38,256 38,468 C38,680 210,852 422,852 C592,852 726,747 768,606 C779,570 781,540 781,505 L781,435 L488,435 L383,542 L596,542 L596,553 C566,625 500,670 420,670 C365,670 328,650 328,600 L328,335 C358,300 405,280 455,280 C517,280 572,304 610,345 Z";
export const OPENING_LAYERS=[
 {name:"sombra",d:"M850,492 A425,425 0 1 1 0,492 A425,425 0 1 1 850,492 Z",fill:radial(425,492,425,[0,"#000000",.4],[.86,"#000000",.34],[1,"#000000",0])},
 {name:"hueco",d:"M328,335 C358,300 405,280 455,280 C517,280 572,304 610,345 L700,435 L488,435 L383,542 L596,542 L596,553 C566,625 500,670 420,670 C365,670 328,650 328,600 Z",fill:radial(465,435,215,[0,"#01664E"],[.35,"#015441"],[.7,"#012F28",.8],[1,"#012F28",0])},
 {name:"aro",d:RING,fill:linear(430,84,400,852,[0,"#018B68"],[.1,"#017A5F"],[.26,"#01654F"],[.5,"#01503F"],[.75,"#003F34"],[.9,"#00392F"],[1,"#035A45"])},
 {name:"luz del aro",d:RING,fill:radial(425,515,433,[0,"#03D89A",0],[.74,"#03D89A",0],[.88,"#03C28B",.35],[1,"#04E3A3",.95])},
 {name:"pliegue",d:"M590,542 L610,542 C655,542 683,575 683,625 L683,775 C660,792 630,800 596,800 Z",fill:linear(640,545,645,795,[0,"#001F19",.95],[.3,"#00261F",.8],[.65,"#013A30",.4],[1,"#014A3A",0])},
 {name:"barra",d:"M488,435 L781,435 L781,505 C781,600 750,690 683,752 L683,625 C683,575 655,542 610,542 L383,542 Z",fill:linear(600,435,620,752,[0,"#03CF94"],[.06,"#01B27D"],[.18,"#018F69"],[.33,"#02694F"],[.7,"#025A48"],[1,"#02503F"])},
 {name:"filo blanco",d:"M435,204 C290,204 142,318 122,468 C140,420 168,378 203,350 L203,522 C203,612 262,652 330,695 C410,746 480,783 565,783 C590,783 596,778 596,762 L596,553 C566,625 500,670 420,670 C390,670 366,666 346,657 C333,647 328,632 328,608 L328,310 C328,280 338,257 354,239 C376,218 405,207 435,204 Z",fill:linear(200,300,560,740,[0,"#EAF8F4"],[.5,"#F4FBF8"],[1,"#E4FAF2"])},
 {name:"cinta",d:"M354,239 C292,254 231,292 231,350 L231,520 C231,592 282,638 346,657 C333,647 328,632 328,608 L328,310 C328,280 338,257 354,239 Z",fill:linear(285,240,300,655,[0,"#8FF0DC"],[.2,"#86EEDB"],[.4,"#4DE8CB"],[.55,"#0AE9C0"],[.7,"#02F0B0"],[.85,"#04EC95"],[1,"#01D873"])},
 {name:"cinta baja",d:"M292,668 C304,677 317,686 330,695 C410,746 480,783 565,783 C590,783 596,778 596,762 L596,553 C566,625 500,670 420,670 C390,670 366,666 346,657 C330,655 310,660 292,668 Z",fill:linear(300,665,600,720,[0,"#F0FAF7"],[.06,"#EAFBF6"],[.17,"#9AF4DA"],[.33,"#01EDC4"],[.6,"#0AEBC1"],[.85,"#7DF3D6"],[1,"#9AF6E0"])},
 {name:"brillo del aro",d:"M735,222 C661,136 550,84 422,84 C210,84 38,256 38,468 C38,560 70,645 124,712",width:3.5,stroke:linear(500,84,60,680,[0,"#7CFBD3"],[.35,"#2FE5AE"],[.7,"#12A67E",.8],[1,"#12A67E",0])},
 {name:"brillo de la barra",d:"M385,541 L488,436.5 L781,436.5 L780,540",width:3.5,stroke:linear(383,480,781,500,[0,"#19D9A0"],[.35,"#8CFFDC"],[.8,"#4DEBBB"],[1,"#12A67E",.5])},
 {name:"brillo de la cinta",d:"M346,657 C366,666 390,670 420,670 C500,670 566,625 596,553",width:4,stroke:linear(346,657,596,553,[0,"#FFFFFF",.2],[.3,"#F4FFFB"],[1,"#FFFFFF"])},
];
const BOX="-10 58 870 870";
export function openingSvg(){
 const defs=[],body=[];
 OPENING_LAYERS.forEach((layer,index)=>{
  const g=layer.fill??layer.stroke,id="g-original-"+index,stops=g.stops.map(([at,color,alpha])=>`<stop offset="${at}" stop-color="${color}"${alpha===undefined?"":` stop-opacity="${alpha}"`}/>`).join("");
  defs.push(g.type==="linear"?`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}">${stops}</linearGradient>`:`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${g.cx}" cy="${g.cy}" r="${g.r}">${stops}</radialGradient>`);
  body.push(layer.fill?`<path fill="url(#${id})" d="${layer.d}"/>`:`<path fill="none" stroke="url(#${id})" stroke-width="${layer.width}" stroke-linecap="round" stroke-linejoin="round" d="${layer.d}"/>`);
 });
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BOX}" role="img" aria-label="G de Garciloga"><defs>${defs.join("")}</defs>${body.join("")}</svg>\n`;
}
const argb=(color,alpha=1)=>"#"+Math.round(alpha*255).toString(16).padStart(2,"0").toUpperCase()+color.slice(1);
export function openingVector(){
 // The splash masks the icon to the central two thirds: the 768-unit G becomes 68 of 108.
 const scale=.0885,paths=OPENING_LAYERS.map(layer=>{
  const g=layer.fill??layer.stroke,at=g.type==="linear"
   ?`android:type="linear" android:startX="${g.x1}" android:startY="${g.y1}" android:endX="${g.x2}" android:endY="${g.y2}"`
   :`android:type="radial" android:centerX="${g.cx}" android:centerY="${g.cy}" android:gradientRadius="${g.r}"`;
  const items=g.stops.map(([o,c,a])=>`<item android:offset="${o}" android:color="${argb(c,a)}"/>`).join("");
  return `        <path android:pathData="${layer.d}"${layer.stroke?` android:strokeWidth="${layer.width}" android:strokeLineCap="round" android:strokeLineJoin="round"`:""}>
            <aapt:attr name="android:${layer.fill?"fill":"stroke"}Color"><gradient ${at}>${items}</gradient></aapt:attr>
        </path>`;
 }).join("\n");
 return `<?xml version="1.0" encoding="utf-8"?>
<!-- G original del propietario. Generado por scripts/brand-opening-mark.mjs: no editar a mano. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <group android:translateX="${(54-409.5*scale).toFixed(3)}" android:translateY="${(54-468*scale).toFixed(3)}" android:scaleX="${scale}" android:scaleY="${scale}">
${paths}
    </group>
</vector>
`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 await writeFile(new URL("../docs/brand/garciloga-g-original.svg",import.meta.url),openingSvg());
 await writeFile(new URL("../mobile/android/app/src/main/res/drawable/splash_icon.xml",import.meta.url),openingVector());
 console.log("Generated docs/brand/garciloga-g-original.svg and the Android splash icon.");
}
