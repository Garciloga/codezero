/** Avoid redundant full-tree React renders caused by identical/minor WebView
 * scroll samples. World coordinates remain unchanged for minimap navigation. */
export type VisibleTreeArea=Readonly<{left:number;top:number;width:number;height:number}>;
export function sameVisibleTreeArea(
 a:VisibleTreeArea,b:VisibleTreeArea,tolerance=0.25,
):boolean {
 if(!Number.isFinite(tolerance)||tolerance<0)return false;
 for(const key of ['left','top','width','height'] as const){
  if(!Number.isFinite(a[key])||!Number.isFinite(b[key])||
     Math.abs(a[key]-b[key])>tolerance)return false;
 }
 return true;
}
