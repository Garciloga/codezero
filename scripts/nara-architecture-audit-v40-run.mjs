import {auditArchitecture} from './lib/nara-architecture-audit-v40.mjs';
import {loadAuditRecords} from './lib/nara-architecture-evidence-v40.mjs';
console.log(JSON.stringify(auditArchitecture(loadAuditRecords()),null,2));
