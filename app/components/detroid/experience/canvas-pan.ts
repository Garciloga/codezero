/** Identifies the single mouse pointer allowed to pan a recorded route.
 * Other pointers (including touch) retain native scroll/pinch behavior. */
export type CanvasPan = Readonly<{pointerId:number;x:number;y:number;left:number;top:number}>;
export function beginCanvasPan(
 pointerId:number,x:number,y:number,left:number,top:number,
):CanvasPan|null{
 if(!Number.isSafeInteger(pointerId)||![x,y,left,top].every(Number.isFinite))return null;
 return {pointerId,x,y,left,top};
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
