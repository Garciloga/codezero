/** Scoped choice-page state for an authorized, selected history node. */
export type ChoiceSelection=Readonly<{selected:number;page:number}>;
export function choiceSelectionForNode(state:ChoiceSelection,selected:number):ChoiceSelection{
 const safe=Number.isSafeInteger(selected)&&selected>=0?selected:0;
 return state.selected===safe?state:{selected:safe,page:0};
}
export function selectChoicePage(state:ChoiceSelection,selected:number,page:number):ChoiceSelection{
 const aligned=choiceSelectionForNode(state,selected);
 const next=Number.isSafeInteger(page)&&page>=0?page:0;
 return {...aligned,page:next};
}
