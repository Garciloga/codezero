import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildTalentLiveSchemaBundle} from './schema-bundle-lib.mjs';
const {files,sql}=buildTalentLiveSchemaBundle();
writeFileSync('/tmp/talent-live-schema.sql',sql);
console.log(JSON.stringify({files,bytes:Buffer.byteLength(sql),sha256:createHash('sha256').update(sql).digest('hex')}));
