'use client';

import type {KeyboardEvent,RefObject} from 'react';
import type {Locale} from '../../../../lib/localization/shared';
import type {TreeWindow} from './tree-projection';
import {copyForTree} from './tree-copy';
import styles from './decision-tree.module.css';

/** Tactile presentation of the same bounded, authorized history as the canvas.
 * Never accepts a scenario, reconstructs future steps or submits a decision. */
export default function DecisionStages({window,selected,locale,detailId,onSelect,onKey,buttonRefs}:{
 window:TreeWindow;selected:number;locale:Locale;detailId:string;
 onSelect:(index:number)=>void;
 onKey:(event:KeyboardEvent<HTMLButtonElement>,index:number)=>void;
 buttonRefs:RefObject<Map<number,HTMLButtonElement>>;
}){
 const t=copyForTree(locale);
 return <nav className={styles.stages} aria-label={t.stages}>
  <p className={styles.stageIntro}>{t.stageHelp}</p>
  <ol start={window.start+1} aria-label={t.stageHelp}>
   {window.nodes.map(({index,node})=><li key={index+':'+node.id}>
    <button type="button" className={styles.stage} aria-controls={detailId}
     aria-pressed={index===selected} aria-current={node.status==='current'?'step':undefined}
     tabIndex={index===selected?0:-1} onClick={()=>onSelect(index)} onKeyDown={event=>onKey(event,index)}
     ref={element=>{if(element)buttonRefs.current.set(index,element);else buttonRefs.current.delete(index);}}>
     <span className={styles.stageOrdinal} aria-hidden="true">{index+1}</span>
     <span className={styles.stageContent}>
      <small>{node.status==='current'?t.active:node.status==='completed'?t.done:t.visited}</small>
      <strong>{node.title}</strong>
      {node.decision&&<span>{node.decision.label}</span>}
     </span>
    </button>
   </li>)}
  </ol>
 </nav>;
}
