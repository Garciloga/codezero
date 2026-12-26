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

/** Keep the unoccluded reference while IME stays open, including brief focus gaps.
 * A blur alone is not evidence that the keyboard has closed on Android WebView.
 * Width changes distinguish orientation changes from height-only IME resizes.
 */
export type ViewportBaselineInput={
 baselineHeight:number;baselineWidth:number;layoutHeight:number;visibleHeight:number;width:number
};
export function nextMobileViewportBaseline(input:ViewportBaselineInput){
 const {baselineHeight,baselineWidth,layoutHeight,visibleHeight,width}=input;
 if(![baselineHeight,baselineWidth,layoutHeight,visibleHeight,width].every(Number.isFinite)||
    baselineHeight<=0||baselineWidth<=0||layoutHeight<=0||visibleHeight<=0||width<=0)
  return {height:baselineHeight,width:baselineWidth};
 if(Math.abs(width-baselineWidth)>40)return {height:layoutHeight,width};
 // Do not reset to a shrunken innerHeight during focusout/focusin while IME is present.
 // Only a near-full visual viewport demonstrates recovery of the reference height.
 if(visibleHeight>=baselineHeight-24)return {height:layoutHeight,width};
 return {height:Math.max(baselineHeight,layoutHeight),width};
}

/** The keyboard can remain visibly open for one or more frames after a blur.
 * Keep the dock hidden until the visual viewport expands again, rather than
 * flashing it between focusout/focusin events. Never infer IME from blur alone.
 */
export type MobileDockVisibility={
 keyboard:boolean;previousKeyboard:boolean;editing:boolean;
 baselineHeight:number;visibleHeight:number;width:number
};
export function shouldHideMobileDock(state:MobileDockVisibility){
 const {keyboard,previousKeyboard,editing,baselineHeight,visibleHeight,width}=state;
 if(![baselineHeight,visibleHeight,width].every(Number.isFinite)||
    baselineHeight<=0||visibleHeight<=0||width<=0||width>900)return false;
 if(keyboard)return true;
 if(editing||!previousKeyboard)return false;
 return baselineHeight-visibleHeight>Math.max(120,baselineHeight*.2);
}
