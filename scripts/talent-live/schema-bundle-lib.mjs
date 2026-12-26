import {readFileSync} from 'node:fs';
/** Builds the reviewed additive Talent adoption bundle (shared by the CLI and the rollback test). */
export function buildTalentLiveSchemaBundle(){
 const order=JSON.parse(readFileSync('scripts/talent-integration-12/schema-order.json','utf8'));
 const files=[order.foundation,...order.extensions,'scripts/talent-live/schema.sql'];
 const sql='-- Reviewed additive Talent adoption. No fixture data, flags, roles, or payments.\n'+files.map(file=>'\n-- Source: '+file+'\n'+readFileSync(file,'utf8').replace(/^begin;\s*$/gmi,'').replace(/^commit;\s*$/gmi,'')).join('\n')+'\nnotify pgrst, \'reload schema\';\n';
 return {files,sql};
}
