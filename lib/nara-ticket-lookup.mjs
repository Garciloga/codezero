// Strict conversion for user-entered ticket IDs; never trusts a claimed owner/tenant.
// Authorization and existence are checked later, in the authenticated ticket detail page.
export function parseNaraTicketNumber(value) {
  if(typeof value!=='string') return null;
  const text=value.trim();
  if(!/^[1-9][0-9]{0,14}$/.test(text)) return null;
  const number=Number(text);
  return Number.isSafeInteger(number) && number>0 ? number : null;
}
