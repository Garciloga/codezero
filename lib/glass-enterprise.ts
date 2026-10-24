export type GlassEffects='opaque'|'subtle'|'full';
/** Capability hints only, never persisted or transmitted. Unknown hardware uses the modest preset. */
export function glassEffects({reducedTransparency=false,highContrast=false,forcedColors=false,saveData=false,memory,cores,coarse=false}:{reducedTransparency?:boolean;highContrast?:boolean;forcedColors?:boolean;saveData?:boolean;memory?:number;cores?:number;coarse?:boolean}):GlassEffects{
 if(reducedTransparency||highContrast||forcedColors||saveData)return 'opaque';
 if((memory!==undefined&&memory<=4)||(cores!==undefined&&cores<=4)||coarse)return 'subtle';
 return memory!==undefined&&cores!==undefined?'full':'subtle';
}
