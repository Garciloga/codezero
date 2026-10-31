import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const manifest=readFileSync(new URL('../docs/integrations/slack-app-manifest.yaml',import.meta.url),'utf8');
const oauth=readFileSync(new URL('../lib/slack-tenant-server.ts',import.meta.url),'utf8');
test('Slack app manifest scopes agree with the server-side OAuth installer',()=>{
 assert.match(manifest,/\s+- chat:write\s/);
 assert.match(manifest,/\s+- channels:read\s/);
 assert.match(manifest,/\s+- commands\s/);
 assert.match(oauth,/const SCOPES = 'chat:write,channels:read,commands';/);
});
test('Manifest supports only signed uninstall events and no message reading',()=>{
 assert.match(manifest,/app_uninstalled/);
 assert.doesNotMatch(manifest,/\s+- messages\.history|\s+- channels:history|\s+- im:history/);
 assert.match(manifest,/token_rotation_enabled: false/);
});
