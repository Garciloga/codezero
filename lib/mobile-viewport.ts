/** Geometry only: never inspect field values or infer a keyboard from focus alone. */
export function isKeyboardEditor(element:Element|null){
 if(!(element instanceof HTMLElement))return false;
 if(element.isContentEditable)return true;
 if(element instanceof HTMLTextAreaElement)return !element.readOnly&&!element.disabled;
 if(!(element instanceof HTMLInputElement)||element.readOnly||element.disabled)return false;
 return !['button','checkbox','color','file','hidden','image','radio','range','reset','submit'].includes(element.type);
}
export type ViewportGeometry={layoutHeight:number;visibleHeight:number;offsetTop:number;scale:number;baselineHeight:number;editing:boolean};
export function mobileViewportState(input:ViewportGeometry){
 const {layoutHeight,visibleHeight,offsetTop,scale,baselineHeight,editing}=input;
 if(![layoutHeight,visibleHeight,offsetTop,scale,baselineHeight].every(Number.isFinite)||layoutHeight<=0||visibleHeight<=0||scale<=0)return null;
 // Pinch zoom shrinks the visual viewport too. Keep the prior state until scale returns to one.
 if(Math.abs(scale-1)>.05)return null;
 const baseline=Math.max(layoutHeight,baselineHeight),occlusion=Math.max(0,baseline-visibleHeight);
 return {height:Math.round(visibleHeight),top:Math.max(0,Math.round(offsetTop)),keyboard:editing&&occlusion>Math.max(120,baseline*.2)};
}
