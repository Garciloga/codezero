// Navigation metadata only. Each route independently verifies authorization on the server.
export const INTERNAL_OPERATIONS = Object.freeze([
  {id:'finance',permission:'finance.view',titleKey:'financeModule',descriptionKey:'financeDesc',href:'/internal/finance'},
  {id:'team',permission:'staff.view',titleKey:'teamModule',descriptionKey:'teamDesc',href:'/internal/team',ownerOnly:true},
  {id:'support',permission:'support.view',titleKey:'supportModule',descriptionKey:'supportDesc',href:'/internal/support'},
  {id:'success',permission:'cs.view',titleKey:'csModule',descriptionKey:'csDesc',href:'/internal/cs'},
  {id:'sales',permission:'sales.view',titleKey:'salesModule',descriptionKey:'salesDesc',href:'/internal/sales'},
  {id:'marketing',permission:'marketing.view',titleKey:'marketingModule',descriptionKey:'marketingDesc',href:'/internal/marketing'},
  {id:'academic',permission:'academic.view',titleKey:'academicModule',descriptionKey:'modulePending',href:null},
  {id:'engineering',permission:'engineering.view',descriptionKey:'engineeringDesc',titleKey:'engineeringModule',href:'/internal/operations'},
  {id:'audit',permission:'security.audit',titleKey:'auditModule',descriptionKey:'auditDesc',href:'/internal/audit'},
]);

export function visibleInternalOperations(permissions, owner = false, courseEditor = false) {
  const granted = permissions instanceof Set
    ? permissions : new Set(Array.isArray(permissions) ? permissions : []);
  const available = [];
  const planned = [];
  for (const original of INTERNAL_OPERATIONS) {
    const module = original.id==='academic'&&courseEditor ? {...original,href:'/internal/academic/courses',descriptionKey:'academicDesc'} : original;
    if (!granted.has(module.permission)) continue;
    const accessible = Boolean(module.href && (!module.ownerOnly || owner));
    const item = {...module, href: accessible ? module.href : null};
    (accessible ? available : planned).push(item);
  }
  return {available, planned};
}
