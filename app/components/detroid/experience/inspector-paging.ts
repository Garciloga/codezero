/** Visual-only pagination state, scoped to the selected authorized node.
 * Returning to a previously visited node must not revive stale pages. */
export type InspectorPages = Readonly<{
 selected:number;
 metricsPage:number;
 effectsPage:number;
}>;
export type InspectorPageKind = 'metricsPage'|'effectsPage';
export function pagesForSelectedNode(current:InspectorPages, selected:number):InspectorPages {
 const target=Number.isSafeInteger(selected)&&selected>=0?selected:0;
 return current.selected===target?current:{selected:target,metricsPage:0,effectsPage:0};
}
export function selectInspectorPage(
 current:InspectorPages,selected:number,kind:InspectorPageKind,page:number,
):InspectorPages {
 const aligned=pagesForSelectedNode(current,selected);
 const next=Number.isSafeInteger(page)&&page>=0?page:0;
 return kind==='metricsPage'?{...aligned,metricsPage:next}:{...aligned,effectsPage:next};
}
