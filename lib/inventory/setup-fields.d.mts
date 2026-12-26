export type SetupKind="location"|"category"|"default_categories"|"grant"|"reorder";
export function setupFields(kind:SetupKind,raw:Record<string,string>):Record<string,string|number|boolean|null>;
