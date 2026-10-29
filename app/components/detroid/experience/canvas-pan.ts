/** Identifies the single mouse pointer allowed to pan a recorded route.
 * Other pointers (including touch) retain native scroll/pinch behavior. */
export type CanvasPan = Readonly<{pointerId:number;x:number;y:number;left:number;top:number}>;
export function beginCanvasPan(
 pointerId:number,x:number,y:number,left:number,top:number,
):CanvasPan|null{
 if(!Number.isSafeInteger(pointerId)||![x,y,left,top].every(Number.isFinite))return null;
 return {pointerId,x,y,left,top};
}
/** Never advertise an active drag until the browser actually owns the pointer.
 * Some embedded WebViews reject capture on a detached/cancelled pointer. */
export function captureCanvasPan(
 pointerId:number,x:number,y:number,left:number,top:number,
 capture:(pointerId:number)=>void,
):CanvasPan|null{
 const start=beginCanvasPan(pointerId,x,y,left,top);
 if(!start)return null;
 try { capture(pointerId); } catch { return null; }
 return start;
}
export function moveCanvasPan(
 start:CanvasPan|null,pointerId:number,x:number,y:number,
):{left:number;top:number}|null{
 if(!start||start.pointerId!==pointerId||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return {left:start.left+start.x-x,top:start.top+start.y-y};
}
export function finishCanvasPan(start:CanvasPan|null,pointerId:number):CanvasPan|null{
 return start&&start.pointerId===pointerId?null:start;
}
