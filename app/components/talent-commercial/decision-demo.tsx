'use client';
import {useState} from 'react';
import type {CommercialCopy} from '../../../lib/talent/commercial/copy';
import styles from './site.module.css';
import { Button } from "../../ui";
export default function DecisionDemo({copy:c}:{copy:CommercialCopy}) {
  const [choice,setChoice]=useState<'a'|'b'|null>(null);
  return <section className={styles.panel} aria-labelledby="talent-decision">
    <p className={styles.kicker}>{c.demo}</p><h2 id="talent-decision">{c.decision}</h2><p>{c.scenario}</p>
    <div className={styles.actions} role="group" aria-label={c.decision}>
      <Button variant="secondary" aria-pressed={choice==='a'} onClick={()=>setChoice('a')}>{c.optionA}</Button>
      <Button variant="secondary" aria-pressed={choice==='b'} onClick={()=>setChoice('b')}>{c.optionB}</Button>
    </div>
    <div className={styles.outcome} role="status" aria-live="polite">{choice ? <><p>{choice==='a'?c.resultA:c.resultB}</p><Button variant="secondary" onClick={()=>setChoice(null)}>{c.reset}</Button></> : <p>{c.demoText}</p>}</div>
  </section>;
}
