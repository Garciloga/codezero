'use client';
import {useState} from 'react';
import type {CommercialCopy} from '../../../lib/talent/commercial/copy';
import styles from './site.module.css';
export default function DecisionDemo({copy:c}:{copy:CommercialCopy}) {
  const [choice,setChoice]=useState<'a'|'b'|null>(null);
  return <section className={styles.panel} aria-labelledby="talent-decision">
    <p className={styles.kicker}>{c.demo}</p><h2 id="talent-decision">{c.decision}</h2><p>{c.scenario}</p>
    <div className={styles.actions} role="group" aria-label={c.decision}>
      <button type="button" aria-pressed={choice==='a'} onClick={()=>setChoice('a')}>{c.optionA}</button>
      <button type="button" aria-pressed={choice==='b'} onClick={()=>setChoice('b')}>{c.optionB}</button>
    </div>
    <div className={styles.outcome} role="status" aria-live="polite">{choice ? <><p>{choice==='a'?c.resultA:c.resultB}</p><button type="button" onClick={()=>setChoice(null)}>{c.reset}</button></> : <p>{c.demoText}</p>}</div>
  </section>;
}
