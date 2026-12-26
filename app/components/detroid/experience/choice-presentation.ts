import {projectChoicePage,type ChoiceLabel} from './choice-page.ts';

/** Presentation preference, not an authorization check. The caller supplies only
 * choices previously projected from the authorized Journey. */
export function projectPresentedChoicePage(
  choices: readonly ChoiceLabel[]|null|undefined,
  requestedPage:number,
  currentAuthorized:boolean,
  showChoices:boolean,
){
  return projectChoicePage(currentAuthorized&&showChoices?choices:[],requestedPage);
}
