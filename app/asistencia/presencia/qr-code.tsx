import LocalizedClient from "../../components/localization/client";
import {qrModules} from "../../../lib/time-tracking/qr-matrix";

/** Offline-compatible QR, generated entirely in the browser; no external APIs or fees. */
export function OfficeQr({value}:{value:string}){
 const modules=qrModules(value);
 const squares:string[]=[];
 for(let y=0;y<modules.length;y++)for(let x=0;x<modules.length;x++)
  if(modules[y][x])squares.push(`M${x+4} ${y+4}h1v1h-1z`);
 return <LocalizedClient><svg viewBox="0 0 41 41" role="img" aria-label="Código QR temporal de asistencia"
  style={{width:"min(100%,360px)",height:"auto",borderRadius:12,background:"#fff",padding:8}}>
  <rect x="0" y="0" width="41" height="41" fill="white"/>
  <path d={squares.join("")} fill="#071c2e"/>
 </svg></LocalizedClient>;
}
