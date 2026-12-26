import type {PracticeAction} from '../../lib/detroid/practice-actions';
import type {JourneyNode} from '../../lib/detroid/retrospective';
import type {PracticeCopy} from '../../lib/localization/detroid-practice';

export default function DetroidPracticeActions({actions,decisions,copy:t,disabled,onExplore}:{actions:PracticeAction[];decisions:JourneyNode[];copy:PracticeCopy;disabled:boolean;onExplore:(sequence:number)=>void}){
 if(!actions.length)return null;
 return <section className="detroid-practice-actions">
  <h3>{t.title}</h3><p>{t.notice}</p>
  <ol>{actions.map(action=>{
   const source=decisions.find(node=>node.id===action.sourceNode&&node.decision?.sequence===action.sourceSequence);
   if(!source?.decision)return null;
   return <li key={action.id}>
    <h4>{action.title}</h4><p>{action.reason}</p>
    <details><summary>{t.source} {action.sourceSequence}</summary><p>{source.title}</p><p>{source.decision.label}</p><blockquote>{source.decision.reason}</blockquote></details>
    <p><strong>{t.objective}: </strong>{action.objective}</p>
    <p><strong>{t.closure}: </strong>{action.closure}</p>
    <button type="button" disabled={disabled} onClick={()=>onExplore(action.sourceSequence)}>{t.explore} · {action.sourceSequence}</button>
   </li>;
  })}</ol>
 </section>;
}
