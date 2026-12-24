import {BRAND_BOX,BRAND_LAYERS,type Layer} from "../../lib/brand/original-g.mjs";
// The owner's original G, drawn once in lib/brand/original-g.mjs.
// The glyph replaces the first letter of the wordmark; do not duplicate it.
const layers=BRAND_LAYERS.filter(layer=>layer.part!=="ground");
const id=(layer:Layer)=>"g-original-"+layers.indexOf(layer);
const draw=(layer:Layer)=>layer.fill
 ?<path key={layer.name} fill={`url(#${id(layer)})`} d={layer.d}/>
 :<path key={layer.name} fill="none" stroke={`url(#${id(layer)})`} strokeWidth={layer.width} strokeLinecap="round" strokeLinejoin="round" d={layer.d}/>;
export function BrandGlyph(){return <>
 <defs>{layers.map(layer=>{
  const g=(layer.fill??layer.stroke)!;
  const colours=g.stops.map(([offset,color,opacity])=><stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity}/>);
  return g.type==="linear"
   ?<linearGradient key={layer.name} id={id(layer)} gradientUnits="userSpaceOnUse" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2}>{colours}</linearGradient>
   :<radialGradient key={layer.name} id={id(layer)} gradientUnits="userSpaceOnUse" cx={g.cx} cy={g.cy} r={g.r}>{colours}</radialGradient>;
 })}</defs>
 <g>{layers.filter(layer=>layer.part==="ring").map(draw)}</g>
 <g>{layers.filter(layer=>layer.part==="ribbon").map(draw)}</g>
</>;}
export default function BrandMark({label,className}:{label?:string;className?:string}){
 return <svg className={"brand-mark"+(className?" "+className:"")} viewBox={BRAND_BOX} role={label?"img":undefined} aria-label={label} aria-hidden={label?undefined:true} focusable="false"><BrandGlyph/></svg>;
}
