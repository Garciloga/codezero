'use client';

import LocalizedClient from "../../localization/client";
import {useEffect,useId,useLayoutEffect,useMemo,useRef,useState,type FormEvent,type KeyboardEvent,type MouseEvent,type PointerEvent} from 'react';
import type {Journey} from '../../../../lib/detroid/retrospective';
import type {Locale} from '../../../../lib/localization/shared';
import {clampTreeIndex,indexForRecordedSequence,projectTreeWindow} from './tree-projection';
import {copyForTree} from './tree-copy';
import {minimapFraction,minimapTarget,minimapKeyboardTarget} from './minimap-viewport';
import {clampTreeZoom,fitTreeZoom,zoomAroundPointer,type ZoomAnchor} from './tree-zoom';
import {projectCausalPresentation,type CausalPresentation} from './causal-visual';
import {projectChoicePage} from './choice-page';
import {canExposeCurrentChoiceLabels} from './choice-visibility';
import {recordedTreeJump} from './tree-jump';
import {recordedCausalNavigation} from './causal-navigation';
import {sameVisibleTreeArea} from './visible-tree-area';
import {choiceSelectionForNode,selectChoicePage} from './choice-selection';
import {captureCanvasPan,moveCanvasPan,finishCanvasPan,type CanvasPan} from './canvas-pan';
import DecisionStages from './decision-stages';
import DecisionInspector from './decision-inspector';
import styles from './decision-tree.module.css';
import { Button } from "../../../ui";

const STEP_X=248,NODE_WIDTH=194,NODE_HEIGHT=132,BOARD_HEIGHT=425;
const point=(slot:number)=>({x:24+slot*STEP_X,y:74+(slot%2)*136});

/** Rendering-only: pass authorized Journey; clear or remount on access/revision changes.
 * Do not pass Scenario or unrevealed branches to the browser. */
export default function DetroidDecisionTree({journey,locale,stageTitle,metricNames}:{journey:Journey|null;locale:Locale;stageTitle?:string;metricNames?:Readonly<Record<string,string>>}){
 const t=copyForTree(locale), heading=useId(),detailId=useId(),effectSummaryId=useId(),markerId=useId(),jumpId=useId();
 const viewport=useRef<HTMLDivElement>(null),nodeRefs=useRef(new Map<number,HTMLButtonElement>()),keyboardFocus=useRef(false);
 const pendingEffectInspection=useRef<number|null>(null);
 const [selectedIndex,setSelectedIndex]=useState(()=>Math.max(0,(journey?.nodes.length??1)-1));
 const [zoom,setZoom]=useState(1);
 const [centerRequest,setCenterRequest]=useState(0);
 const pendingZoom=useRef<ZoomAnchor|null>(null);
 const [compact,setCompact]=useState(false);
 const [view,setView]=useState<'canvas'|'stages'|null>(null);
 const presentation=view??(compact?'stages':'canvas');
 const stageRefs=useRef(new Map<number,HTMLButtonElement>());
 useEffect(()=>{
  const media=typeof matchMedia==='function'?matchMedia('(max-width:700px)'):null;
  const update=()=>setCompact(media?media.matches:document.documentElement.clientWidth<=700);
  update();
  if(media&&typeof media.addEventListener==='function'){
   media.addEventListener('change',update);return()=>media.removeEventListener('change',update);
  }
  globalThis.addEventListener('resize',update);
  return()=>globalThis.removeEventListener('resize',update);
 },[]);
 const [showChoices,setShowChoices]=useState(true);
 const [choiceSelection,setChoiceSelection]=useState(()=>({selected:Math.max(0,(journey?.nodes.length??1)-1),page:0}));
 const [jumpValue,setJumpValue]=useState('');
 const [jumpInvalid,setJumpInvalid]=useState(false);
 const [causalMode,setCausalMode]=useState<CausalPresentation>('all');
 const [visibleArea,setVisibleArea]=useState({left:0,top:0,width:0,height:0});
 const drag=useRef<CanvasPan|null>(null);
 // Canvas pointer gestures must not survive the canvas-to-stages transition.
 useEffect(()=>{
  if(presentation!=='canvas'){drag.current=null;pendingZoom.current=null;}
 },[presentation]);
 const total=journey?.nodes.length??0,selected=clampTreeIndex(selectedIndex,total);
 const choiceState=choiceSelectionForNode(choiceSelection,selected);
 useEffect(()=>{setChoiceSelection(previous=>choiceSelectionForNode(previous,selected));},[selected]);
 const setChoicePage=(page:number)=>setChoiceSelection(previous=>selectChoicePage(previous,selected,page));
 const window=useMemo(()=>journey?projectTreeWindow(journey,selected):null,[journey,selected]);
 const width=48+(window?.nodes.length??0)*STEP_X,isCurrent=selected===total-1;
 // Second presentation guard on the already-authorized Journey; never reveal historical or future options.
 const canShowChoices=canExposeCurrentChoiceLabels(journey,selected);
 const knownChoicePage=useMemo(()=>projectChoicePage(canShowChoices?journey?.choices:[],choiceState.page),
  [canShowChoices,journey?.choices,choiceState.page]);
 const knownChoices=showChoices?knownChoicePage.items:[];
 const causalView=useMemo(()=>window?projectCausalPresentation(window,selected,causalMode):
  {total:0,related:0,connections:[]},[window,selected,causalMode]);
 const causalItems=useMemo(()=>window?recordedCausalNavigation(window):[],[window]);

 const boardHeight=Math.max(BOARD_HEIGHT,80+knownChoices.length*70);
 const boardWidth=width+(knownChoices.length?STEP_X:0);
 function requestZoom(value:number,anchor?:{x:number;y:number}){
  const surface=viewport.current,next=clampTreeZoom(value);
  if(!surface||next===zoom)return;
  pendingZoom.current={oldZoom:zoom,newZoom:next,worldWidth:boardWidth,worldHeight:boardHeight,
   viewportWidth:surface.clientWidth,viewportHeight:surface.clientHeight,
   scrollLeft:surface.scrollLeft,scrollTop:surface.scrollTop,
   anchorX:anchor?.x??surface.clientWidth/2,anchorY:anchor?.y??surface.clientHeight/2};
  setZoom(next);
 }
 function fit(){
  const surface=viewport.current;if(!surface)return;
  requestZoom(fitTreeZoom(surface.clientWidth,surface.clientHeight,boardWidth,boardHeight));
 }
 function resetToCurrent(){
  pendingZoom.current=null;setZoom(1);setCenterRequest(v=>v+1);navigate(total-1,true);
 }
 // Apply the scroll after React has committed the new scaled frame.
 useLayoutEffect(()=>{
  const surface=viewport.current,pending=pendingZoom.current;
  if(!surface||!pending||presentation!=='canvas'||pending.newZoom!==zoom)return;
  pendingZoom.current=null;
  surface.scrollTo({...zoomAroundPointer({...pending,worldWidth:boardWidth,worldHeight:boardHeight,
   viewportWidth:surface.clientWidth,viewportHeight:surface.clientHeight}),behavior:'auto'});
 },[zoom,boardWidth,boardHeight,presentation]);
 // Respect native page accessibility zoom: only Alt+wheel is intercepted here.
 useEffect(()=>{
  const surface=viewport.current;if(!surface||presentation!=='canvas')return;
  const wheel=(event:WheelEvent)=>{
   if(!event.altKey||event.ctrlKey||event.metaKey||event.deltaY===0||drag.current)return;
   event.preventDefault();
   const rect=surface.getBoundingClientRect();
   requestZoom(zoom+(event.deltaY<0?.15:-.15),{
    x:event.clientX-rect.left-surface.clientLeft,
    y:event.clientY-rect.top-surface.clientTop});
  };
  surface.addEventListener('wheel',wheel,{passive:false});
  return()=>surface.removeEventListener('wheel',wheel);
 },[zoom,presentation,boardWidth,boardHeight]);
 function viewportKey(event:KeyboardEvent<HTMLDivElement>){
  if(event.target!==event.currentTarget||event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.key==='+'||event.key==='='){event.preventDefault();requestZoom(zoom+.25);}
  else if(event.key==='-'){event.preventDefault();requestZoom(zoom-.25);}
 }
 function startPan(event:PointerEvent<HTMLDivElement>){
  if(event.pointerType!=='mouse'||event.button!==0||drag.current||
     (event.target as Element).closest('button'))return;
  const surface=event.currentTarget;
  const start=captureCanvasPan(event.pointerId,event.clientX,event.clientY,surface.scrollLeft,surface.scrollTop,
   pointerId=>surface.setPointerCapture(pointerId));
  if(!start)return;
  drag.current=start;
 }
 function pan(event:PointerEvent<HTMLDivElement>){
  const next=moveCanvasPan(drag.current,event.pointerId,event.clientX,event.clientY);
  if(!next)return;
  event.currentTarget.scrollLeft=next.left;event.currentTarget.scrollTop=next.top;
 }
 function stopPan(event:PointerEvent<HTMLDivElement>){
  drag.current=finishCanvasPan(drag.current,event.pointerId);
 }


 useEffect(()=>{
  if(presentation==='stages'){
   const element=stageRefs.current.get(selected),item=element?.parentElement,rail=item?.parentElement;
   // Scroll only the step rail; keep the inspector and the page stable.
   if(item&&rail)rail.scrollTo({left:Math.max(0,item.offsetLeft-(rail.clientWidth-item.offsetWidth)/2),behavior:'auto'});
   if(keyboardFocus.current){element?.focus({preventScroll:true});keyboardFocus.current=false;}
   return;
  }
  const element=nodeRefs.current.get(selected),surface=viewport.current;
  if(!element||!surface||!window)return;
  const p=point(selected-window.start);
  surface.scrollTo({left:Math.max(0,(p.x+NODE_WIDTH/2)*zoom-surface.clientWidth/2),
   top:Math.max(0,(p.y+NODE_HEIGHT/2)*zoom-surface.clientHeight/2),behavior:'auto'});
  if(keyboardFocus.current){element.focus({preventScroll:true});keyboardFocus.current=false;}
 },[selected,window?.start,presentation,centerRequest]);

 useEffect(()=>{
  const surface=viewport.current;if(!surface)return;
  const update=()=>{
   const next={left:surface.scrollLeft/zoom,top:surface.scrollTop/zoom,
    width:surface.clientWidth/zoom,height:surface.clientHeight/zoom};
   setVisibleArea(previous=>sameVisibleTreeArea(previous,next)?previous:next);
  };
  update();surface.addEventListener('scroll',update,{passive:true});
  // Older Android WebViews may not expose ResizeObserver.
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(update):null;
  observer?.observe(surface);globalThis.addEventListener('resize',update);
  return()=>{surface.removeEventListener('scroll',update);observer?.disconnect();globalThis.removeEventListener('resize',update);};
 },[zoom,total,window?.start,boardWidth,presentation]);
 // The accessible text alternative opens the recorded effects disclosure,
 // not the tiny graph node. Focus only after React commits the selected item.
 function focusRecordedEffects(){
  const summary=document.getElementById(effectSummaryId);
  if(!summary)return;
  const details=summary.parentElement;
  if(details?.tagName==='DETAILS')(details as HTMLDetailsElement).open=true;
  summary.focus({preventScroll:true});
  summary.scrollIntoView({block:'nearest',behavior:'auto'});
 }
 function inspectRecordedEffects(index:number){
  const target=clampTreeIndex(index,total);
  pendingEffectInspection.current=target;
  keyboardFocus.current=false;
  if(target===selected){pendingEffectInspection.current=null;focusRecordedEffects();}
  else setSelectedIndex(target);
 }
 useEffect(()=>{
  if(pendingEffectInspection.current!==selected)return;
  pendingEffectInspection.current=null;
  focusRecordedEffects();
 },[selected,effectSummaryId]);
 function submitJump(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const destination=recordedTreeJump(jumpValue,total);
  if(destination===null){setJumpInvalid(true);return;}
  setJumpInvalid(false);setJumpValue('');navigate(destination,true);
 }
 function navigate(next:number,focus=false){
  const target=clampTreeIndex(next,total);
  if(focus&&target===selected){
   (presentation==='stages'?stageRefs.current:nodeRefs.current).get(target)?.focus({preventScroll:true});
   keyboardFocus.current=false;return;
  }
  keyboardFocus.current=focus;setSelectedIndex(target);
 }
 function handleKey(event:KeyboardEvent<HTMLButtonElement>,index:number){
  const next=event.key==='ArrowRight'?index+1:event.key==='ArrowLeft'?index-1:
   event.key==='Home'?0:event.key==='End'?total-1:null;
  if(next===null)return;event.preventDefault();navigate(next,true);
 }
 function focusCause(sequence:number){
  if(!journey)return;const target=indexForRecordedSequence(journey,sequence);
  if(target!==null)navigate(target,true);
 }
 // Map operations only scroll the current authorized window; they never select a decision.
 function minimapContext(){
  const surface=viewport.current;
  return surface?{surface,bounds:{worldWidth:boardWidth,worldHeight:boardHeight,zoom,
   viewportWidth:surface.clientWidth,viewportHeight:surface.clientHeight}}:null;
 }
 function scrollToMinimap(x:number,y:number){
  const context=minimapContext();if(!context)return;
  context.surface.scrollTo({...minimapTarget(x,y,context.bounds),behavior:'auto'});
 }
 function onMinimapClick(event:MouseEvent<HTMLButtonElement>){
  if(event.detail===0){
   // Enter/Space on the map re-centers the selected *known* node.
   const p=point(selected-window!.start);
   scrollToMinimap((p.x+NODE_WIDTH/2)/boardWidth,(p.y+NODE_HEIGHT/2)/boardHeight);return;
  }
  const fraction=minimapFraction(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect());
  if(fraction)scrollToMinimap(fraction.x,fraction.y);
 }
 function onMinimapKey(event:KeyboardEvent<HTMLButtonElement>){
  const context=minimapContext();if(!context)return;
  const target=minimapKeyboardTarget({left:context.surface.scrollLeft,top:context.surface.scrollTop},
   event.key,context.bounds);
  if(!target)return;
  event.preventDefault();context.surface.scrollTo({...target,behavior:'auto'});
 }
 const status=(value:Journey['nodes'][number]['status'])=>value==='current'?t.active:value==='completed'?t.done:t.visited;

 return <LocalizedClient><section className={styles.root} lang={locale} aria-labelledby={heading}>
  <header className={styles.heading}><p className={styles.kicker}>GARCILOGA · PRISMA</p>
   <h2 id={heading}>{t.title}</h2><p>{t.intro}</p></header>
  {!journey||total===0||!window?<p role="status" className={styles.empty}>{t.noNodes}</p>:<>
   <div className={styles.viewSwitcher} role="group" aria-label={t.view}>
    <Button variant="secondary" aria-pressed={presentation==='stages'} onClick={()=>setView('stages')}>{t.stages}</Button>
    <Button variant="secondary" aria-pressed={presentation==='canvas'} onClick={()=>setView('canvas')}>{t.canvas}</Button>
   </div>
   <div className={styles.toolbar} role="group" aria-label={t.title}>
    <Button variant="secondary" disabled={selected===0} onClick={()=>navigate(selected-1,true)}>{t.previous}</Button>
    <Button variant="secondary" disabled={selected>=total-1} onClick={()=>navigate(selected+1,true)}>{t.next}</Button>
    <Button variant="secondary" disabled={isCurrent} onClick={()=>navigate(total-1,true)}>{t.current}</Button>
    <form className={styles.jumpForm} onSubmit={submitJump} noValidate>
     <label htmlFor={jumpId}>{t.jumpTo}</label>
     <input id={jumpId} name="recorded-decision" type="text" inputMode="numeric" autoComplete="off" maxLength={8}
      value={jumpValue} placeholder={'1–'+total} aria-invalid={jumpInvalid}
      onChange={event=>{setJumpValue(event.currentTarget.value);setJumpInvalid(false);}}/>
     <Button variant="secondary" type="submit" disabled={!jumpValue.trim()}>{t.jumpGo}</Button>
     {jumpInvalid&&<span role="alert" className={styles.jumpError}>{t.jumpError}</span>}
    </form>
    {presentation==='canvas'&&<>
    <Button variant="secondary" disabled={zoom<=.05} onClick={()=>requestZoom(zoom-.25)}>{t.zoomOut}</Button>
    <output aria-live="off">{Math.round(zoom*100)}%</output>
    <Button variant="secondary" disabled={zoom>=1.5} onClick={()=>requestZoom(zoom+.25)}>{t.zoomIn}</Button>
    <Button variant="secondary" onClick={fit}>{t.fit}</Button>
    <Button variant="secondary" onClick={resetToCurrent}>{t.center}</Button>
    </>}
    {canShowChoices&&knownChoicePage.total>0&&<Button variant="secondary" aria-pressed={showChoices} onClick={()=>setShowChoices(v=>!v)}>{showChoices?t.collapse:t.expand}</Button>}
   </div>
   {presentation==='canvas'&&<div className={styles.causalFilters} role="group" aria-label={t.causalFilters}>
    <Button variant="secondary" aria-pressed={causalMode==='all'} onClick={()=>setCausalMode('all')}>{t.causalAll}</Button>
    <Button variant="secondary" aria-pressed={causalMode==='focused'} onClick={()=>setCausalMode('focused')}>{t.causalFocused}</Button>
    <Button variant="secondary" aria-pressed={causalMode==='hidden'} onClick={()=>setCausalMode('hidden')}>{t.causalHidden}</Button>
    <output aria-live="polite">{t.causal}: {causalView.connections.length} / {causalView.total}</output>
   </div>}
   {presentation==='canvas'&&<p className={styles.help}>{t.keyHelp}</p>}
   <details className={styles.causalNavigator}>
    <summary>{t.causalNavigate} ({causalItems.length})</summary>
    <p>{t.causalNavigateHelp}</p>
    {causalItems.length?<ol>
     {causalItems.map(item=><li key={item.from+':'+item.to}>
      <span>{t.causal}: </span>
      <Button variant="secondary" onClick={()=>navigate(item.from,true)}>
       {t.causalSource} {item.from+1} · {item.fromTitle}
      </Button>
      <span aria-hidden="true"> → </span>
      <Button variant="secondary" onClick={()=>navigate(item.to,true)}>
       {t.causalTarget} {item.to+1} · {item.toTitle}
      </Button>
     </li>)}
    </ol>:<p>{t.noObservedCausalLinks}</p>}
   </details>
   {presentation==='canvas'&&<div className={styles.legend} aria-label={t.path}>
    <span><i className={styles.pathKey} aria-hidden="true"/> {t.path}</span>
    {causalView.connections.length>0&&<span><i className={styles.causalKey} aria-hidden="true"/> {t.causal}</span>}
    {knownChoices.length>0&&<span><i className={styles.choiceKey} aria-hidden="true"/> {t.choiceUnobserved}</span>}
   </div>}
   <p className={styles.windowCounter} role="status" aria-live="polite">{t.page}: {window.start+1}–{window.end} {t.of} {window.total}</p>
   <div className={styles.canvasLayout}>
   {presentation==='stages'?<div className={styles.stageStack}>
    <DecisionStages window={window} selected={selected} locale={locale} detailId={detailId}
     onSelect={index=>navigate(index,true)} onKey={handleKey} buttonRefs={stageRefs}/>
    {canShowChoices&&showChoices&&knownChoicePage.total>0&&<section className={styles.stageChoices} aria-label={t.choices}>
     <header><h3>{t.choices}</h3><p>{t.knownOption}</p></header>
     <ol start={knownChoicePage.start+1}>{knownChoicePage.items.map(choice=><li key={choice.id}>{choice.label}</li>)}</ol>
     {knownChoicePage.pages>1&&<nav className={styles.choicePager} aria-label={t.choicePages}>
      <Button variant="secondary" disabled={!knownChoicePage.hasPrevious} onClick={()=>setChoicePage(knownChoicePage.page-1)}>{t.choicePrevious}</Button>
      <output aria-live="polite">{t.choiceRange}: {knownChoicePage.start+1}–{knownChoicePage.end} {t.of} {knownChoicePage.total}</output>
      <Button variant="secondary" disabled={!knownChoicePage.hasNext} onClick={()=>setChoicePage(knownChoicePage.page+1)}>{t.choiceNext}</Button>
     </nav>}
    </section>}
   </div>:<div className={styles.canvasArea}>
   <div className={styles.viewport} ref={viewport} tabIndex={0} role="region" aria-label={t.viewport}
    onKeyDown={viewportKey} onPointerDown={startPan} onPointerMove={pan} onPointerUp={stopPan} onPointerCancel={stopPan} onLostPointerCapture={stopPan}>
    <div className={styles.scaledFrame} style={{width:boardWidth*zoom,height:boardHeight*zoom}}>
     <div className={styles.world} style={{width:boardWidth,height:boardHeight,transform:'scale('+zoom+')'}}>
      <svg className={styles.connections} viewBox={'0 0 '+boardWidth+' '+boardHeight} aria-hidden="true" focusable="false">
       <defs><marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" className={styles.arrow}/></marker></defs>
       {window.links.filter(link=>link.kind==='path').concat(causalView.connections.map(({from,to,causeSequence})=>({
        from,to,causeSequence,kind:'observed_cause' as const
       }))).map(link=>{
        const a=point(link.from-window.start),b=point(link.to-window.start),cause=link.kind==='observed_cause';
        const x1=cause?a.x+NODE_WIDTH/2:a.x+NODE_WIDTH,y1=cause?a.y:a.y+NODE_HEIGHT/2;
        const x2=cause?b.x+NODE_WIDTH/2:b.x,y2=cause?b.y:b.y+NODE_HEIGHT/2;
        const d=cause?'M '+x1+' '+y1+' C '+x1+' 24, '+x2+' 24, '+x2+' '+y2:
         'M '+x1+' '+y1+' C '+(x1+24)+' '+y1+', '+(x2-24)+' '+y2+', '+x2+' '+y2;
        return <path key={link.kind+':'+link.from+':'+link.to} className={cause?(link.from===selected||link.to===selected?styles.causalSelected:styles.causalLine):styles.pathLine} d={d} fill="none" markerEnd={'url(#'+markerId+')'}/>;
       })}
       {knownChoices.map((choice,index)=>{const from=point(total-1-window.start);return <path key={'choice:'+choice.id} className={styles.choiceLine}
        d={'M '+(from.x+NODE_WIDTH)+' '+(from.y+NODE_HEIGHT/2)+' C '+width+' '+(from.y+NODE_HEIGHT/2)+', '+width+' '+(100+index*70)+', '+(width+20)+' '+(100+index*70)} fill="none"/>;})}
      </svg>
      {knownChoices.map((choice,index)=><div className={styles.availableChoice} key={choice.id} style={{left:width+20,top:74+index*70,width:NODE_WIDTH}}><small>{t.knownOption}</small><strong>{choice.label}</strong></div>)}
      {window.nodes.map(({index,node})=>{
       const p=point(index-window.start);
       return <button type="button" key={index+':'+node.id} className={styles.node}
        style={{left:p.x,top:p.y,width:NODE_WIDTH,height:NODE_HEIGHT}}
        data-active={index===selected} data-current={node.status==='current'}
        data-causal-related={causalView.connections.some(link=>link.from===index||link.to===index)?'true':undefined}
        aria-pressed={index===selected} aria-current={node.status==='current'?'step':undefined}
        aria-controls={detailId} tabIndex={index===selected?0:-1}
        ref={el=>{if(el)nodeRefs.current.set(index,el);else nodeRefs.current.delete(index);}}
        onClick={()=>navigate(index,true)} onKeyDown={event=>handleKey(event,index)}>
        <span className={styles.ordinal}>{index+1} · {status(node.status)}</span>
        <strong>{node.title}</strong>
        {node.decision&&<span className={styles.choice}>{node.decision.label}</span>}
       </button>;
      })}
     </div>
    </div>
   </div>
   <nav className={styles.minimap} aria-label={t.minimap}>
    <span>{t.minimap}</span>
    <button type="button" className={styles.minimapControl} aria-label={t.minimapHelp}
     title={t.minimapHelp} onClick={onMinimapClick} onKeyDown={onMinimapKey}>
    <svg className={styles.overview} preserveAspectRatio="none" viewBox={'0 0 '+boardWidth+' '+boardHeight} aria-hidden="true" focusable="false">
     {window.links.filter(l=>l.kind==='path').map(l=>{const a=point(l.from-window.start),b=point(l.to-window.start);return <path key={l.from+':'+l.to} d={'M '+(a.x+NODE_WIDTH/2)+' '+(a.y+NODE_HEIGHT/2)+' L '+(b.x+NODE_WIDTH/2)+' '+(b.y+NODE_HEIGHT/2)} stroke="currentColor" fill="none" strokeWidth="6"/>;})}
     {window.nodes.map(({index})=>{const p=point(index-window.start);return <rect key={index} x={p.x} y={p.y} width={NODE_WIDTH} height={NODE_HEIGHT} rx="16" fill="currentColor" opacity={index===selected?1:.3}/>;})}
     <rect x={visibleArea.left} y={visibleArea.top} width={Math.min(boardWidth,visibleArea.width)} height={Math.min(boardHeight,visibleArea.height)} fill="none" stroke="currentColor" strokeWidth="5" strokeDasharray="12 6"/>
    </svg></button>
    <div>{window.nodes.map(({index,node})=><Button variant="secondary" key={index+':'+node.id} aria-label={(index+1)+': '+node.title} aria-pressed={index===selected} onClick={()=>navigate(index,true)}><span>{index+1}</span></Button>)}</div>
   </nav>
   {canShowChoices&&showChoices&&knownChoicePage.pages>1&&<nav className={styles.choicePager} aria-label={t.choicePages}>
    <Button variant="secondary" disabled={!knownChoicePage.hasPrevious} onClick={()=>setChoicePage(knownChoicePage.page-1)}>{t.choicePrevious}</Button>
    <output aria-live="polite">{t.choiceRange}: {knownChoicePage.start+1}–{knownChoicePage.end} {t.of} {knownChoicePage.total}</output>
    <Button variant="secondary" disabled={!knownChoicePage.hasNext} onClick={()=>setChoicePage(knownChoicePage.page+1)}>{t.choiceNext}</Button>
   </nav>}
   </div>}
   <DecisionInspector id={detailId} journey={journey} selected={selected} locale={locale}
    stageTitle={stageTitle} metricNames={metricNames} onCause={focusCause}
    effectsId={effectSummaryId} showChoices={showChoices} choicePage={knownChoicePage.page} onChoicePage={setChoicePage}/>
   </div>
   <details className={styles.textAlternative}><summary>{t.showText}</summary>
    <p>{t.page}: {window.start+1}–{window.end} {t.of} {total}</p>
    <ol start={window.start+1}>{window.nodes.map(({index,node})=><li key={index+':'+node.id}>
     <strong>{node.title}</strong> ({status(node.status)})
     {node.decision&&<><p>{node.decision.label} · {t.reason}: {node.decision.reason}</p>
      {node.decision.effects.length>0&&<p>{t.effects}: {node.decision.effects.length}. <Button variant="secondary" aria-controls={effectSummaryId} onClick={()=>inspectRecordedEffects(index)}>{t.effectsInspect}</Button></p>}
     </>}
    </li>)}</ol>
    <div className={styles.textPagination}>
     <Button variant="secondary" disabled={window.start===0} onClick={()=>navigate(Math.max(0,window.start-1))}>{t.previous}</Button>
     <Button variant="secondary" disabled={window.end===total} onClick={()=>navigate(Math.min(total-1,window.end))}>{t.next}</Button>
    </div>
   </details>
   <p className={styles.disclaimer}>{t.review}</p>
  </>}
 </section></LocalizedClient>;
}

