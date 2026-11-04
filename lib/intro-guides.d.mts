export const INTRO_GUIDE_IDS: readonly ('recorrido'|'diagnostico')[];
export function introGuideKey(userId:string,guide:string):string|null;
export function guideIsFinished(storage:Pick<Storage,'getItem'>|null,userId:string,guide:string):boolean;
export function finishGuide(storage:Pick<Storage,'setItem'>|null,userId:string,guide:string):boolean;
export function reopenGuide(storage:Pick<Storage,'removeItem'>|null,userId:string,guide:string):boolean;
