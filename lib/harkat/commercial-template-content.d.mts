export function personalizeCommercialTemplate<T extends {version:string;body:string;files:Array<{content_id:string|null}>}>(template:T,email:string):T;
