'use client';

import {useEffect,useId,useRef,useState,type KeyboardEvent} from 'react';
import type {Journey} from '../../../../lib/detroid/retrospective';
import type {Locale} from '../../../../lib/localization/shared';
import {clampTreeIndex,indexForRecordedSequence,projectTreeWindow} from './tree-projection';
import {copyForTree} from './tree-copy';
import styles from './decision-tree.module.css';

const STEP_X=248,NODE_WIDTH=194,NODE_HEIGHT=132,BOARD_HEIGHT=425;
const point=(slot:number)=>({x:24+slot*STEP_X,y:74+(slot%2)*136});

/** Rendering-only: pass authorized Journey; clear or remount on access/revision changes.
 * Do not pass Scenario or unrevealed branches to the browser. */
export default function DetroidDecisionTree({journey,locale}:{journey:Journey|null;locale:Locale}){
 const t=copyForTree(locale), heading=useId(),detailId=useId(),markerId=useId();
 const viewport=useRef<HTMLDivElement>(null),nodeRefs=useRef(new Map<number,HTMLButtonElement>()),keyboardFocus=useRef(false);
 const [selectedIndex,setSelectedIndex]=useState(()=>Math.max(0,(journey?.nodes.length??1)-1));
 const [zoom,setZoom]=useState(1);
 const total=journey?.nodes.length??0,selected=clampTreeIndex(selectedIndex,total);
 const window=journey?projectTreeWindow(journey,selected):null;
 const currentNode=journey?.nodes[selected]??null;
 const width=48+(window?.nodes.length??0)*STEP_X,isCurrent=selected===total-1;

 useEffect(()=>{
  const element=nodeRefs.current.get(selected),surface=viewport.current;
  if(!element||!surface||!window)return;
  const p=point(selected-window.start);
  surface.scrollTo({left:Math.max(0,(p.x+NODE_WIDTH/2)*zoom-surface.clientWidth/2),
   top:Math.max(0,(p.y+NODE_HEIGHT/2)*zoom-surface.clientHeight/2),behavior:'auto'});
  if(keyboardFocus.current){element.focus({preventScroll:true});keyboardFocus.current=false;}
 },[selected,zoom,window?.start]);

 function navigate(next:number,focus=false){keyboardFocus.current=focus;setSelectedIndex(clampTreeIndex(next,total));}
 function handleKey(event:KeyboardEvent<HTMLButtonElement>,index:number){
  const next=event.key==='ArrowRight'?index+1:event.key==='ArrowLeft'?index-1:
   event.key==='Home'?0:event.key==='End'?total-1:null;
  if(next===null)return;event.preventDefault();navigate(next,true);
 }
 function focusCause(sequence:number){
  if(!journey)return;const target=indexForRecordedSequence(journey,sequence);
  if(target!==null)navigate(target,true);
 }
 const status=(value:Journey['nodes'][number]['status'])=>value==='current'?t.active:value==='completed'?t.done:t.visited;
 const formattedDelta=(delta:Record<string,number>)=>Object.entries(delta)
  .map(([metric,value])=>metric+': '+(value>0?'+':'')+value).join('; ');

 return <section className={styles.root} lang={locale} aria-labelledby={heading}>
  <header className={styles.heading}><p className={styles.kicker}>DETROID · GARCILOGA</p>
   <h2 id={heading}>{t.title}</h2><p>{t.intro}</p></header>
  {!journey||total===0||!window?<p role="status" className={styles.empty}>{t.noNodes}</p>:<>
   <div className={styles.toolbar} role="group" aria-label={t.title}>
    <button type="button" disabled={selected===0} onClick={()=>navigate(selected-1,true)}>{t.previous}</button>
    <button type="button" disabled={selected>=total-1} onClick={()=>navigate(selected+1,true)}>{t.next}</button>
    <button type="button" disabled={isCurrent} onClick={()=>navigate(total-1,true)}>{t.current}</button>
    <button type="button" disabled={zoom<=.75} onClick={()=>setZoom(v=>Math.max(.75,v-.25))}>{t.zoomOut}</button>
    <output aria-live="off">{Math.round(zoom*100)}%</output>
    <button type="button" disabled={zoom>=1.5} onClick={()=>setZoom(v=>Math.min(1.5,v+.25))}>{t.zoomIn}</button>
   </div>
   <p className={styles.help}>{t.keyHelp}</p>
   <div className={styles.legend} aria-label={t.path}>
    <span><i className={styles.pathKey} aria-hidden="true"/> {t.path}</span>
    <span><i className={styles.causalKey} aria-hidden="true"/> {t.causal}</span>
   </div>
   <p className={styles.windowCounter} role="status" aria-live="polite">{t.page}: {window.start+1}–{window.end} {t.of} {window.total}</p>
   <div className={styles.viewport} ref={viewport} tabIndex={0} role="region" aria-label={t.viewport}>
    <div className={styles.scaledFrame} style={{width:width*zoom,height:BOARD_HEIGHT*zoom}}>
     <div className={styles.world} style={{width,height:BOARD_HEIGHT,transform:'scale('+zoom+')'}}>
      <svg className={styles.connections} viewBox={'0 0 '+width+' '+BOARD_HEIGHT} aria-hidden="true" focusable="false">
       <defs><marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" className={styles.arrow}/></marker></defs>
       {window.links.map(link=>{
        const a=point(link.from-window.start),b=point(link.to-window.start),cause=link.kind==='observed_cause';
        const x1=cause?a.x+NODE_WIDTH/2:a.x+NODE_WIDTH,y1=cause?a.y:a.y+NODE_HEIGHT/2;
        const x2=cause?b.x+NODE_WIDTH/2:b.x,y2=cause?b.y:b.y+NODE_HEIGHT/2;
        const d=cause?'M '+x1+' '+y1+' C '+x1+' 24, '+x2+' 24, '+x2+' '+y2:
         'M '+x1+' '+y1+' C '+(x1+24)+' '+y1+', '+(x2-24)+' '+y2+', '+x2+' '+y2;
        return <path key={link.kind+':'+link.from+':'+link.to} className={cause?styles.causalLine:styles.pathLine} d={d} fill="none" markerEnd={'url(#'+markerId+')'}/>;
       })}
      </svg>
      {window.nodes.map(({index,node})=>{
       const p=point(index-window.start);
       return <button type="button" key={index+':'+node.id} className={styles.node}
        style={{left:p.x,top:p.y,width:NODE_WIDTH,height:NODE_HEIGHT}}
        data-active={index===selected} data-current={node.status==='current'}
        aria-pressed={index===selected} aria-current={node.status==='current'?'step':undefined}
        aria-controls={detailId} tabIndex={index===selected?0:-1}
        ref={el=>{if(el)nodeRefs.current.set(index,el);else nodeRefs.current.delete(index);}}
        onClick={()=>navigate(index)} onKeyDown={event=>handleKey(event,index)}>
        <span className={styles.ordinal}>{index+1} · {status(node.status)}</span>
        <strong>{node.title}</strong>
        {node.decision&&<span className={styles.choice}>{node.decision.label}</span>}
       </button>;
      })}
     </div>
    </div>
   </div>
   <section id={detailId} className={styles.details} aria-live="polite" aria-atomic="true">
    <h3>{t.selected}: {selected+1} · {currentNode?.title}</h3>
    <p>{status(currentNode!.status)}</p>
    {currentNode?.decision?<>
     <p><strong>{currentNode.decision.label}</strong></p>
     <p><strong>{t.reason}:</strong> {currentNode.decision.reason}</p>
     <p>{t.confidence}: {currentNode.decision.confidence}% · {currentNode.decision.assistance==='guided'?t.guided:t.independent}</p>
     <h4>{t.effects}</h4>
     {currentNode.decision.effects.length?<ul>{currentNode.decision.effects.map(effect=>
      <li key={effect.key}><span>{t.effectFrom} </span>
       <button type="button" className={styles.causeButton} onClick={()=>focusCause(effect.causeSequence)}>{effect.causeSequence}</button>
       <span>; {t.effectNow} {effect.observedSequence}: {formattedDelta(effect.delta)}</span>
      </li>)}</ul>:<p>{t.noEffects}</p>}
    </>:isCurrent&&!journey.finished?<>
     <h4>{t.choices}</h4>{journey.choices.length?<ul>{journey.choices.map(choice=><li key={choice.id}>{choice.label}</li>)}</ul>:<p>{t.noChoices}</p>}
    </>:null}
   </section>
   <details className={styles.textAlternative}><summary>{t.showText}</summary>
    <p>{t.page}: {window.start+1}–{window.end} {t.of} {total}</p>
    <ol start={window.start+1}>{window.nodes.map(({index,node})=><li key={index+':'+node.id}>
     <strong>{node.title}</strong> ({status(node.status)})
     {node.decision&&<><p>{node.decision.label} · {t.reason}: {node.decision.reason}</p>
      {node.decision.effects.map(effect=><p key={effect.key}>{t.effectFrom} {effect.causeSequence}; {t.effectNow} {effect.observedSequence}: {formattedDelta(effect.delta)}</p>)}
     </>}
    </li>)}</ol>
    <div className={styles.textPagination}>
     <button type="button" disabled={window.start===0} onClick={()=>navigate(Math.max(0,window.start-1))}>{t.previous}</button>
     <button type="button" disabled={window.end===total} onClick={()=>navigate(Math.min(total-1,window.end))}>{t.next}</button>
    </div>
   </details>
   <p className={styles.disclaimer}>{t.review}</p>
  </>}
 </section>;
}
