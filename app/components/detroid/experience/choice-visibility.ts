import type {Journey} from '../../../../lib/detroid/retrospective';

/** A second presentation guard for the PUBLIC Journey already authorized by
 * experience-surface. This is not an access-control replacement. */
export function canExposeCurrentChoiceLabels(
 journey: Pick<Journey,'nodes'|'current'|'finished'> | null,
 selected: number,
): boolean {
 if(!journey||journey.finished||!Number.isSafeInteger(selected)||journey.nodes.length===0||
    selected!==journey.nodes.length-1)return false;
 const node=journey.nodes[selected];
 return node.id===journey.current&&node.status==='current'&&node.decision===null;
}
