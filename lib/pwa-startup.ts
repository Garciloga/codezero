/** Existing PWA: one source for generated launch artwork and Apple link metadata. */
export const PWA_STARTUP_PROFILES=[
 {width:360,height:800,scale:3},{width:390,height:844,scale:3},
 {width:430,height:932,scale:3},{width:768,height:1024,scale:2},
 {width:1024,height:768,scale:2},
] as const;

export const PWA_STARTUP_IMAGES=PWA_STARTUP_PROFILES.map(({width,height,scale})=>({
 url:"/pwa/startup-"+width+"x"+height+".png",
 media:"(device-width: "+Math.min(width,height)+"px) and (device-height: "+Math.max(width,height)+"px) and (-webkit-device-pixel-ratio: "+scale+") and (orientation: "+(width>height?"landscape":"portrait")+")",
}));
