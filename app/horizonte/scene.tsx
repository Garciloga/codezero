import {memo} from "react";
import type {SceneMode} from "../../lib/horizonte/scene";
import s from "./horizonte.module.css";

const STARS=[[40,210,1.6],[88,238,1.2],[130,205,1.4],[262,60,1.6],[300,110,1.3],[352,150,1.8],[330,215,1.3],[270,175,1.2],[372,85,1.2],[228,130,1.4]];
const Tree=({x,y,k}:{x:number;y:number;k:number})=><g transform={`translate(${x} ${y}) scale(${k})`}>
 <rect className={s.trunk} x="-2" y="-8" width="4" height="12" rx="2"/><path className={s.tree} d="M0 -44 C12 -34 14 -8 0 -6 C-14 -8 -12 -34 0 -44 Z"/></g>;
const Cloud=({x,y,k,c}:{x:number;y:number;k:number;c:string})=><g className={c}><path className={s.cloud} transform={`translate(${x} ${y}) scale(${k})`} d="M14 34 a14 14 0 0 1 2 -28 a20 20 0 0 1 37 -2 a15 15 0 0 1 9 30 z"/></g>;

/** Paisaje decorativo: los colores salen de las variables --hz-* de la escena activa. */
export default memo(function Scene({mode,angle,low}:{mode:SceneMode;angle:number;low:boolean}){
 return <svg className={s.scene} aria-hidden="true" focusable="false" viewBox={low?"0 176 390 206":"0 28 390 400"} preserveAspectRatio="xMidYMax slice">
  <g className={s.stars} data-on={mode==="noche"||undefined}>{STARS.map(([x,y,r])=><circle key={x} cx={x} cy={y} r={r}/>)}</g>
  <g transform={low?"translate(50 0)":"translate(58 6)"}><g className={s.orbit} style={{transform:`rotate(${angle}deg)`}}>
   <circle className={s.halo} cx="195" cy="232" r="42"/><circle className={s.sun} cx="195" cy="232" r="27"/></g></g>
  {!low&&<Cloud x={96} y={252} k={.6} c={s.driftA}/>}<Cloud x={296} y={low?206:112} k={low?.7:1} c={s.driftB}/>
  <path className={s.h1} d="M0 318 C60 282 110 300 160 310 C220 322 270 268 390 300 V470 H0 Z"/>
  <path className={s.h2} d="M0 352 C80 322 150 350 220 346 C290 342 330 318 390 334 V470 H0 Z"/>
  <Tree x={56} y={346} k={.8}/><Tree x={74} y={350} k={.6}/><Tree x={330} y={336} k={.9}/><Tree x={352} y={338} k={.65}/>
  <path className={s.h3} d="M0 392 C90 362 170 384 240 376 C300 370 350 372 390 384 V470 H0 Z"/>
  <path className={s.road} d="M150 470 C160 430 250 430 236 404 C228 390 196 392 204 378 L212 377 C210 390 262 386 262 408 C262 434 226 440 222 470 Z"/>
 </svg>;
});
