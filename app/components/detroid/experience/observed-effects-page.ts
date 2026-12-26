/** Bounded visual pages for effects already validated by the authorized
 * retrospective inspector. Pagination does not reveal a scenario or future node. */
export type ObservedEffectRow = {
  key: string;
  causeSequence: number;
  observedSequence: number;
  delta: readonly {metric: string;value: number|null}[];
};
export const OBSERVED_EFFECT_PAGE_SIZE=4;
export function projectObservedEffectsPage(
  effects: readonly ObservedEffectRow[]|null|undefined,
  requestedPage: number,
) {
  const list:readonly ObservedEffectRow[]=Array.isArray(effects)?effects:[];
  const total=list.length;
  const pages=Math.max(1,Math.ceil(total/OBSERVED_EFFECT_PAGE_SIZE));
  const page=Number.isSafeInteger(requestedPage)
    ?Math.max(0,Math.min(pages-1,requestedPage)):0;
  const start=page*OBSERVED_EFFECT_PAGE_SIZE;
  const end=Math.min(start+OBSERVED_EFFECT_PAGE_SIZE,total);
  const items=list.slice(start,end).map(item=>({
    key:item.key,causeSequence:item.causeSequence,
    observedSequence:item.observedSequence,
    delta:item.delta.slice(0,128).map(({metric,value})=>({metric,value})),
  }));
  return {items,total,page,pages,start,end,hasPrevious:page>0,hasNext:page<pages-1};
}
