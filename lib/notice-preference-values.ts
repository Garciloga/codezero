/** Pure conversion of checked (enabled) notice types into the database's disabled list.
 * Never trust the browser as authority for notification categories.
 */
export function disabledFromEnabled(enabled:readonly string[],types:readonly string[]){
 const selected=new Set(enabled);
 return types.filter(type=>!selected.has(type));
}
